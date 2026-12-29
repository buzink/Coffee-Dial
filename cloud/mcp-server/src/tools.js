// MCP tools. The user id comes only from the verified bearer token (ctx.uid), never from the tool
// arguments, so a tool has no way to name another user's data.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { LimitError, NotFoundError, ValidationError } from './errors.js';
import { Store } from './store.js';
import * as entities from './entities.js';
import { createPhotoUpload } from './photos.js';
import { BREW_SHAPE, GEAR_SHAPE, COFFEE_SHAPE, BAG_SHAPE, RECIPE_SHAPE } from './validate.js';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const APPLY_NOTE = 'Dry run by default: with apply false (the default) nothing is written and the proposed change is returned. '
  + 'Show the change to the user and only call again with apply true after they agree.';

const listLimit = (cfg) => z.number().int().min(1).max(cfg.listMax).optional()
  .describe(`Rows to return (1 to ${cfg.listMax}). Default: all, up to the maximum.`);

function toolError(err, log) {
  if (err instanceof ValidationError || err instanceof NotFoundError || err instanceof LimitError) {
    return { isError: true, content: [{ type: 'text', text: err.message }] };
  }
  log('tool_failed', { name: err?.name || 'Error', code: err?.code || null });
  return { isError: true, content: [{ type: 'text', text: 'The server could not complete this request. Try again later.' }] };
}

export function createMcpServer({ cfg, db, key, uid, email, log = () => {} }) {
  const store = new Store(db, uid);
  const server = new McpServer({ name: 'coffee-dial', version: '1.0.0' });

  const tool = (name, config, fn) => {
    server.registerTool(name, config, async (args) => {
      try {
        const result = await fn(args ?? {});
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      } catch (err) {
        return toolError(err, log);
      }
    });
  };

  tool('list_coffees', {
    title: 'List coffees',
    description: 'List the signed-in user\'s coffees (coffees): roaster, name, origin, altitude, process, roast, rating, tasting notes and whether it has a photo.',
    inputSchema: z.object({ limit: listLimit(cfg) }),
    annotations: READ_ONLY,
  }, (args) => entities.listCoffees(store, args, cfg));

  tool('list_bags', {
    title: 'List bags',
    description: 'List the user\'s bags (bags) of coffee: which coffee each bag is, stock, beans left, price and dates.',
    inputSchema: z.object({ limit: listLimit(cfg), includeArchived: z.boolean().optional() }),
    annotations: READ_ONLY,
  }, (args) => entities.listBags(store, args, cfg));

  tool('list_brews', {
    title: 'List brews',
    description: 'List the user\'s brews (coffees), newest first: method, dose, yield, time, temperature, rating, grinder gear and notes.',
    inputSchema: z.object({
      limit: listLimit(cfg),
      beanId: z.string().max(128).optional().describe('Only brews on this bag id'),
      method: z.string().max(80).optional().describe('Only brews with this method, for example V60'),
    }),
    annotations: READ_ONLY,
  }, (args) => entities.listBrews(store, args, cfg));

  tool('list_gear', {
    title: 'List gear',
    description: 'List the user\'s gear: grinders, brewers and other equipment, with methods and archive state.',
    inputSchema: z.object({ limit: listLimit(cfg), includeArchived: z.boolean().optional() }),
    annotations: READ_ONLY,
  }, (args) => entities.listGear(store, args, cfg));

  tool('list_recipes', {
    title: 'List recipes',
    description: 'List the user\'s brew recipes: method, dose, water, grind, temperature, linked gear and timed steps (bloom, pour, swirl, drain, drawdown, steep, custom).',
    inputSchema: z.object({ limit: listLimit(cfg), includeArchived: z.boolean().optional() }),
    annotations: READ_ONLY,
  }, (args) => entities.listRecipes(store, args, cfg));

  tool('get_analysis', {
    title: 'Analysis summary',
    description: 'Counts and average ratings per brew method, per bag and per recipe, computed on the server. Unrated brews are counted but not averaged.',
    inputSchema: z.object({}),
    annotations: READ_ONLY,
  }, () => entities.getAnalysis(store));

  tool('get_brew_graph', {
    title: 'Brew graph (scale capture)',
    description: 'Read the scale capture of one brew. Large: call only when the user asks for the graph of a specific brew.',
    inputSchema: z.object({ brewId: z.string().min(1).max(128) }),
    annotations: READ_ONLY,
  }, (args) => entities.getBrewGraph(store, args, cfg));

  tool('upsert_coffee', {
    title: 'Add or change a coffee',
    description: `Add a coffee or change one by id. Coffee details only: roaster, name, farmer, origin, altitude, process, roast, rating, tasting notes. ${APPLY_NOTE}`,
    inputSchema: z.object(COFFEE_SHAPE).passthrough(),
    annotations: WRITE,
  }, (args) => entities.upsertCoffee(store, cfg, args));

  tool('create_photo_upload', {
    title: 'Upload a coffee photo',
    description: 'Get a short-lived upload link for the photo of one coffee. Nothing changes until a file is sent to the link; '
      + 'then the photo is saved right away, so show the user which photo goes to which coffee and upload only after they agree. '
      + 'Send the file itself as the request body with the returned method, URL and headers, for example with curl. '
      + 'Never paste image data into a tool call. JPEG, PNG or WebP. The link works for one photo; do not show it to the user.',
    inputSchema: z.object({
      coffeeId: z.string().min(1).max(128),
      replace: z.boolean().default(false).describe('Set to true to replace a photo the coffee already has'),
    }),
    annotations: WRITE,
  }, (args) => createPhotoUpload(store, { cfg, key, email }, args));

  tool('upsert_bag', {
    title: 'Add or change a bag',
    description: `Add a bag of a coffee, or change one by id. Bag details only: coffeeTypeId, stock, price, shop URL, dates, archived and frozen. beansLeft is calculated. ${APPLY_NOTE}`,
    inputSchema: z.object(BAG_SHAPE).passthrough(),
    annotations: WRITE,
  }, (args) => entities.upsertBag(store, cfg, args));

  tool('upsert_brew', {
    title: 'Add or change a brew',
    description: `Add a brew (coffee brew) or change one by id. Brew details only: beanId (bag), gearIds (grinder and other gear), method, dose, yield, time, temperature, rating, notes. ${APPLY_NOTE}`,
    inputSchema: z.object(BREW_SHAPE).passthrough(),
    annotations: WRITE,
  }, (args) => entities.upsertBrew(store, cfg, args));

  tool('upsert_gear', {
    title: 'Add or change gear',
    description: `Add a gear item or change one by id: name, type (for example grinder), price, methods and archive state. ${APPLY_NOTE}`,
    inputSchema: z.object(GEAR_SHAPE).passthrough(),
    annotations: WRITE,
  }, (args) => entities.upsertGear(store, cfg, args));

  tool('upsert_recipe', {
    title: 'Add or change a recipe',
    description: `Add a brew recipe or change one by id: name, description, link, method, dose (g), water (g), grind, temp (°C), gearIds and steps. `
      + 'Each step has a type (bloom, pour, swirl, drain, drawdown, steep, custom), startSec, optional endSec, water (g, bloom and pour only), '
      + `an optional temp override and a description; a custom step also has a name. Sending steps replaces all steps. ${APPLY_NOTE}`,
    inputSchema: z.object(RECIPE_SHAPE).passthrough(),
    annotations: WRITE,
  }, (args) => entities.upsertRecipe(store, cfg, args));

  return server;
}
