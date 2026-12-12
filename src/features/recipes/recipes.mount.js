// The page goes into its mount inside <main>; the recipe sheet is an overlay, so it moves to the
// end of <body> like the other card overlays (main can be transformed by the phone menu drawer).
export const mountRecipesView = async () => {
    const mount = document.getElementById('recipesMount');
    if (!mount) return;
    const response = await fetch('./src/features/recipes/recipes.view.html', { cache: 'no-cache' });
    if (!response.ok) {
        throw new Error(`Failed to load view ./src/features/recipes/recipes.view.html: ${response.status}`);
    }
    mount.innerHTML = await response.text();
    const overlay = mount.querySelector('#recipeSheetOverlay');
    if (overlay) document.body.appendChild(overlay);
};
