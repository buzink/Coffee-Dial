import { escapeHtml, openWebUrl } from '../../core/safe-html.js';
        import { WEB_PUSH_VAPID_KEY, app as firebaseApp, auth, db, provider, getFunctionsInstance, loadFunctionsApi, loadMessagingApi, getStorageInstance, loadStorageApi } from '../../config/firebase.js';
        import { signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
        import { collection, collectionGroup, doc, setDoc, addDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocsFromServer, runTransaction, getDocsFromCache, arrayUnion, arrayRemove, onSnapshot, query, writeBatch, deleteField, where, orderBy, limit, startAfter } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
        import { parseBeanconquerorCSV, mapBeanconquerorBrews } from '../../features/import-export/importers/beanconqueror.js';
        import { initEmailLinkAuth } from '../../integrations/email-link-auth.js';
        import { createAiSettingsStore } from '../../core/ai-settings.js';
        import { createHomeSnapshotStore } from '../../core/home-snapshot.js';
        import { createBrewGraphStore } from '../../core/brew-graphs.js';
        import { closeAutoPinToast, closeStickyToast, showAutoPinToast, showToast } from '../../core/notify.js';
        import { closeAppConfirm, openAppConfirm, resolveAppConfirm, installDialogAdapters } from '../../core/confirm.js';
        import { getStarDisplay, formatBeanOpenedDate, formatTime, getRoastBadge } from '../../core/format.js';
        import { createCoffeeDisplayModule } from '../../core/coffee-display.js';
        import { PAGE_ROUTE_KEYS, getVisiblePageKey, initPages } from '../pages.js';
        import { createCardRouting } from '../card-routing.js';
        import { initHeaderNav } from '../header-nav.js';
        import { createCoffeesController } from '../../features/coffees/coffees.controller.js';
        import {
            ensureBrewsCardMounted,
            ensureBrewsFormModalMounted,
            ensureLabResultsModalMounted,
            ensureBrewsTablePrefsMounted,
            ensureBeansCardMounted,
            ensureCoffeeTypeCardMounted,
            ensureGasCardMounted,
            ensureSocialModalMounted,
            ensureMediaModalsMounted,
            ensureStatsMounted,
            ensurePreferencesMounted,
            ensureImportExportMounted,
            ensureGalleryMounted,
            ensureScalesMounted,
            ensureDevicesMounted
        } from '../lazy-mount.js';
        import { createGasController } from '../../features/gas/gas.controller.js';
        import { createRecipesFeature } from '../../features/recipes/recipes.js';
        import { createBeansController } from '../../features/beans/beans.controller.js';
        import { createScalesController } from '../../features/scales/scales.controller.js';
        import { createSocialCoordinator } from '../coordinators/social.coordinator.js';
        import { createBrewsCardActionsModule } from '../../features/brews/brews-card-actions.js';
        import { createBrewsCardUiModule } from '../../features/brews/brews-card-ui.js';
        import { createBrewsCardPhotoModule } from '../../features/brews/brews-card-photo.js';
        import { createBrewsFormModalModule } from '../../features/brews/brews-form-modal.js';
        import { createBrewsTableStatePresetsModule } from '../../features/brews/brews-table-state-presets.js';
        import { createBrewsCoordinator, createBrewsTableCoordinator } from '../coordinators/brews.coordinator.js';
        import { createBrewsController } from '../../features/brews/brews.controller.js';
        import { createBeansStockServiceModule } from '../../features/beans/beans-stock.service.js';
        import { createBeansStockRepoModule } from '../../features/beans/beans-stock.repo.js';
        import { createBrewDrafts } from '../../features/brews/brew-drafts.js';
        import { createBrewsRepo } from '../../features/brews/brews.repo.js';
        import { registerBrewsFilterCommands } from '../../features/brews/brews-filter-commands.js';
        import { createBrewsPinAutopinModule } from '../../features/pin/brews-pin-autopin.js';
        import { createPushNotificationsModule } from '../../features/push-notifications/push-notifications.js';
        import { createDataService } from '../services/data.service.js';
        import { createStorageService } from '../services/storage.service.js';
        import { createFunctionsService } from '../services/functions.service.js';
        import { createAuthService } from '../services/auth.service.js';
        import { createSessionAuthViewModule } from '../../features/session-auth-view/session-auth-view.js';
        import { createStatsAiProfileModule } from '../../features/stats/stats-ai-profile.js';
        import { createBrewFormLookupModule } from '../../features/brews/brew-form-lookup.js';
        import { createBrewFormUiModule } from '../../features/brews/brew-form-ui.js';
        import { createBrewFormActionsModule } from '../../features/brews/brew-form-actions.js';
        import { createBrewCsvRecipeModule } from '../../features/brews/brew-csv-recipe.js';
        import { createBrewRatioCalcModule } from '../../features/brews/brew-ratio-calc.js';
        import { createActionMenuModule } from '../../features/ui/action-menu.js';
        import { createUiShellModule } from '../../features/ui-shell/ui-shell.js';
        import { createMediaModalsModule } from '../../features/media/media-modals.js';
        import { createPinCoordinator } from '../coordinators/pin.coordinator.js';
        import { createActionAssemblies } from './action-assemblies.js';
        import { createInitialAppState } from '../container.state.js';
        import { createSessionStore } from '../stores/session.store.js';
        import { createBrewsStore } from '../stores/brews.store.js';
        import { createBeansStore } from '../stores/beans.store.js';
        import { createCoffeeTypesStore } from '../stores/coffee-types.store.js';
        import { createGasStore } from '../stores/gas.store.js';
        import { createUiStore } from '../stores/ui.store.js';
        import { createRuntimeStore } from '../stores/runtime.store.js';
        import { normalizeNotificationPreferences } from '../../features/notification-preferences/notification-preferences.js';
        import { normalizeIntegrationPreferences } from '../../core/integration-preferences.js';
        import { selectVisibleBrewOrderIds } from '../stores/brews-table.selectors.js';
        import { createAuthStateChangedHandler } from '../runtime/auth-state.js';
        import { createAppLifecycleModule } from '../runtime/app-lifecycle.js';
        import { createOpenAddBrewFromPinned } from '../runtime/open-add-brew.js';
        import { installCardNavigationHandlers } from '../runtime/card-navigation.js';
        import { ensureChartJs, ensureHtml2Canvas } from '../../core/external-libs.js';
        import { isDraftItem } from '../../core/draft-items.js';
        
export const createAppComposition = ({ appCommands = null, appEvents = null } = {}) => {
        const isE2ESeedMode =
            typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('e2eSeed') === '1';

        const emailLinkAuth = initEmailLinkAuth({ auth }) || {};
        installDialogAdapters(showToast);
        
        const initialState = createInitialAppState();
        const columnDefs = initialState.columnDefs;
        const scaData = initialState.scaData;
        const BREWS_PER_PAGE = initialState.BREWS_PER_PAGE;
        const sessionStore = createSessionStore({
            currentUser: initialState.currentUser,
            currentView: initialState.currentView
        });
        const brewsStore = createBrewsStore({ items: initialState.coffees });
        const beansStore = createBeansStore({ items: initialState.beans });
        const coffeeTypesStore = createCoffeeTypesStore({ items: initialState.coffeeTypes });
        const gasStore = createGasStore({ items: initialState.gasItems });
        const uiStore = createUiStore({
            pinnedBrewsPreferences: initialState.pinnedBrewsPreferences,
            currentSort: initialState.currentSort,
            activeFilters: initialState.activeFilters,
            displayedBrewsCount: initialState.displayedBrewsCount
        });
        const runtimeStore = createRuntimeStore({
            unsubscribeData: initialState.unsubscribeData,
            unsubscribeBeans: initialState.unsubscribeBeans,
            unsubscribeCoffeeTypes: initialState.unsubscribeCoffeeTypes,
            unsubscribeGas: initialState.unsubscribeGas,
            unsubscribeNotifications: initialState.unsubscribeNotifications,
            hasLoadedBrews: initialState.hasLoadedBrews,
            hasLoadedBeans: initialState.hasLoadedBeans,
            isPublic: initialState.isPublic,
            lastGalleryVisit: initialState.lastGalleryVisit,
            beansSearch: initialState.beansSearch,
            beansFilters: initialState.beansFilters,
            notificationPrefs: initialState.notificationPrefs,
            integrationPrefs: initialState.integrationPrefs,
            beansSortKey: initialState.beansSortKey,
            beansSortDir: initialState.beansSortDir,
            currentBeanCardId: initialState.currentBeanCardId,
            currentCoffeeTypeId: initialState.currentCoffeeTypeId,
            coffeeTypesSearch: initialState.coffeeTypesSearch,
            coffeeTypesFilters: initialState.coffeeTypesFilters,
            coffeeTypesSortKey: initialState.coffeeTypesSortKey,
            coffeeTypesSortDir: initialState.coffeeTypesSortDir,
            currentGasId: initialState.currentGasId,
            gasSearch: initialState.gasSearch,
            gasFilters: initialState.gasFilters,
            gasSortKey: initialState.gasSortKey,
            gasSortDir: initialState.gasSortDir,
            scaState: initialState.scaState,
            following: initialState.following,
            followers: initialState.followers,
            currentUploadCoffeeId: initialState.currentUploadCoffeeId,
            currentGalleryMode: initialState.currentGalleryMode,
            lastGalleryDoc: initialState.lastGalleryDoc,
            isGalleryLoading: initialState.isGalleryLoading,
            currentStatsData: initialState.currentStatsData,
            currentBeanMeterPeriod: initialState.currentBeanMeterPeriod,
            pendingImportBrews: initialState.pendingImportBrews,
            currentCardCoffee: initialState.currentCardCoffee,
            currentCoffeeCardId: initialState.currentCoffeeCardId,
            currentCardGraphData: initialState.currentCardGraphData,
            currentShareMode: initialState.currentShareMode,
            columnPreferences: initialState.columnPreferences
        });

        // Session store
        const getCurrentUserState = () => sessionStore.getCurrentUser();
        const setCurrentUserState = (value) => {
            if (getCurrentUserState()?.uid !== value?.uid) {
                setIntegrationPreferencesState(null);
                for (const id of ['integrationsRemoveBgApiKey', 'aiGeminiApiKey']) {
                    const field = document.getElementById(id);
                    if (field) field.value = '';
                }
            }
            const result = sessionStore.setCurrentUser(value);
            void brewDrafts.refresh();
            return result;
        };
        const getCurrentViewState = () => sessionStore.getCurrentView();
        const setCurrentViewState = (value) => sessionStore.setCurrentView(value);

        // Domain entity stores
        const getCoffeesState = () => brewsStore.getItems();
        const setCoffeesState = (value) => brewsStore.setItems(value);
        const getBeansState = () => beansStore.getItems();
        const setBeansState = (value) => beansStore.setItems(value);
        const getCoffeeTypesState = () => coffeeTypesStore.getItems();
        const setCoffeeTypesState = (value) => coffeeTypesStore.setItems(value);
        const getGasItemsState = () => gasStore.getItems();
        const setGasItemsState = (value) => gasStore.setItems(value);
        const keepDrafts = (incoming, current) => {
            if (!Array.isArray(incoming) || !incoming.length) return incoming;
            const drafts = (Array.isArray(current) ? current : []).filter(
                (item) => isDraftItem(item) && !incoming.some((next) => next.id === item.id)
            );
            return drafts.length ? [...incoming, ...drafts] : incoming;
        };

        // UI store
        const getPinnedBrewsPreferencesState = () => uiStore.getPinnedBrewsPreferences();
        const setPinnedBrewsPreferencesState = (value) => uiStore.setPinnedBrewsPreferences(value);
        const getCurrentSortState = () => uiStore.getCurrentSort();
        const setCurrentSortState = (value) => uiStore.setCurrentSort(value);
        const getActiveFiltersState = () => uiStore.getActiveFilters();
        const setActiveFiltersState = (value) => uiStore.setActiveFilters(value);
        const getDisplayedBrewsCountState = () => uiStore.getDisplayedBrewsCount();
        const setDisplayedBrewsCountState = (value) => uiStore.setDisplayedBrewsCount(value);

        // Runtime store
        const getRuntime = (key) => runtimeStore.get(key);
        const setRuntime = (key, value) => runtimeStore.set(key, value);

        // Runtime: subscriptions and load flags
        const setUnsubscribeDataState = (value) => setRuntime('unsubscribeData', value);
        const getUnsubscribeDataState = () => getRuntime('unsubscribeData');
        const setUnsubscribeBeansState = (value) => setRuntime('unsubscribeBeans', value);
        const getUnsubscribeBeansState = () => getRuntime('unsubscribeBeans');
        const setUnsubscribeCoffeeTypesState = (value) => setRuntime('unsubscribeCoffeeTypes', value);
        const getUnsubscribeCoffeeTypesState = () => getRuntime('unsubscribeCoffeeTypes');
        const setUnsubscribeGasState = (value) => setRuntime('unsubscribeGas', value);
        const getUnsubscribeGasState = () => getRuntime('unsubscribeGas');
        const setUnsubscribeNotificationsState = (value) => setRuntime('unsubscribeNotifications', value);
        const getUnsubscribeNotificationsState = () => getRuntime('unsubscribeNotifications');
        const getHasLoadedBrewsState = () => getRuntime('hasLoadedBrews');
        const setHasLoadedBrewsState = (value) => setRuntime('hasLoadedBrews', value);
        const getHasLoadedBeansState = () => getRuntime('hasLoadedBeans');
        const setHasLoadedBeansState = (value) => setRuntime('hasLoadedBeans', value);

        // Runtime: profile/gallery visibility
        const getIsPublicState = () => getRuntime('isPublic');
        const setIsPublicState = (value) => setRuntime('isPublic', value);
        const getLastGalleryVisitState = () => getRuntime('lastGalleryVisit');
        const setLastGalleryVisitState = (value) => setRuntime('lastGalleryVisit', value);

        // Runtime: beans/coffees/gas table UI
        const getBeansSearchState = () => getRuntime('beansSearch');
        const setBeansSearchRuntimeState = (value) => setRuntime('beansSearch', value);
        const getBeansFiltersState = () => getRuntime('beansFilters');
        const setBeansFiltersRuntimeState = (value) => setRuntime('beansFilters', value);
        const getNotificationPreferencesState = () =>
            normalizeNotificationPreferences(getRuntime('notificationPrefs'));
        const setNotificationPreferencesState = (value) =>
            setRuntime('notificationPrefs', normalizeNotificationPreferences(value));
        const getIntegrationPreferencesState = () =>
            normalizeIntegrationPreferences(getRuntime('integrationPrefs'));
        const setIntegrationPreferencesState = (value) =>
            setRuntime('integrationPrefs', normalizeIntegrationPreferences(value));
        const getBeansSortKeyState = () => getRuntime('beansSortKey');
        const setBeansSortKeyRuntimeState = (value) => setRuntime('beansSortKey', value);
        const getBeansSortDirState = () => getRuntime('beansSortDir');
        const setBeansSortDirRuntimeState = (value) => setRuntime('beansSortDir', value);
        const getCurrentBeanCardIdState = () => getRuntime('currentBeanCardId');
        const setCurrentBeanCardIdState = (value) => setRuntime('currentBeanCardId', value);
        const getCurrentCoffeeTypeIdState = () => getRuntime('currentCoffeeTypeId');
        const setCurrentCoffeeTypeIdState = (value) => setRuntime('currentCoffeeTypeId', value);
        const getCoffeeTypesSearchState = () => getRuntime('coffeeTypesSearch');
        const setCoffeeTypesSearchRuntimeState = (value) => setRuntime('coffeeTypesSearch', value);
        const getCoffeeTypesFiltersState = () => getRuntime('coffeeTypesFilters');
        const setCoffeeTypesFiltersRuntimeState = (value) => setRuntime('coffeeTypesFilters', value);
        const getCoffeeTypesSortKeyState = () => getRuntime('coffeeTypesSortKey');
        const setCoffeeTypesSortKeyRuntimeState = (value) => setRuntime('coffeeTypesSortKey', value);
        const getCoffeeTypesSortDirState = () => getRuntime('coffeeTypesSortDir');
        const setCoffeeTypesSortDirRuntimeState = (value) => setRuntime('coffeeTypesSortDir', value);
        const getCurrentGasIdState = () => getRuntime('currentGasId');
        const setCurrentGasIdState = (value) => setRuntime('currentGasId', value);
        const getGasSearchState = () => getRuntime('gasSearch');
        const setGasSearchRuntimeState = (value) => setRuntime('gasSearch', value);
        const getGasFiltersState = () => getRuntime('gasFilters');
        const setGasFiltersRuntimeState = (value) => setRuntime('gasFilters', value);
        const getGasSortKeyState = () => getRuntime('gasSortKey');
        const setGasSortKeyRuntimeState = (value) => setRuntime('gasSortKey', value);
        const getGasSortDirState = () => getRuntime('gasSortDir');
        const setGasSortDirRuntimeState = (value) => setRuntime('gasSortDir', value);

        // Runtime: form and social state
        const getScaStateRuntime = () => getRuntime('scaState');
        const setScaStateRuntime = (value) => setRuntime('scaState', value);
        const getFollowingState = () => getRuntime('following');
        const setFollowingRuntimeState = (value) => setRuntime('following', value);
        const setFollowersRuntimeState = (value) => setRuntime('followers', value);

        // Runtime: gallery and stats state
        const getCurrentUploadCoffeeIdState = () => getRuntime('currentUploadCoffeeId');
        const setCurrentUploadCoffeeIdState = (value) => setRuntime('currentUploadCoffeeId', value);
        const getCurrentGalleryModeState = () => getRuntime('currentGalleryMode');
        const setCurrentGalleryModeState = (value) => setRuntime('currentGalleryMode', value);
        const getLastGalleryDocState = () => getRuntime('lastGalleryDoc');
        const setLastGalleryDocState = (value) => setRuntime('lastGalleryDoc', value);
        const getIsGalleryLoadingState = () => getRuntime('isGalleryLoading');
        const setIsGalleryLoadingState = (value) => setRuntime('isGalleryLoading', value);
        const getCurrentStatsDataState = () => getRuntime('currentStatsData');
        const setCurrentStatsDataState = (value) => setRuntime('currentStatsData', value);
        const getCurrentBeanMeterPeriodState = () => getRuntime('currentBeanMeterPeriod');
        const setCurrentBeanMeterPeriodState = (value) => setRuntime('currentBeanMeterPeriod', value);
        const getPendingImportBrewsState = () => getRuntime('pendingImportBrews');
        const setPendingImportBrewsState = (value) => setRuntime('pendingImportBrews', value);

        // Runtime: card/modal context
        const getCurrentCardCoffeeState = () => getRuntime('currentCardCoffee');
        const setCurrentCardCoffeeState = (value) => setRuntime('currentCardCoffee', value);
        const getCurrentCoffeeCardIdState = () => getRuntime('currentCoffeeCardId');
        const setCurrentCoffeeCardIdState = (value) => setRuntime('currentCoffeeCardId', value);
        const getCurrentCardGraphDataState = () => getRuntime('currentCardGraphData');
        const setCurrentCardGraphDataState = (value) => setRuntime('currentCardGraphData', value);
        const getCurrentShareModeState = () => getRuntime('currentShareMode');
        const setCurrentShareModeState = (value) => setRuntime('currentShareMode', value);

        // Runtime: table preferences
        const getColumnPreferencesState = () => getRuntime('columnPreferences');
        const setColumnPreferencesState = (value) => setRuntime('columnPreferences', value);
        const dispatchBrewOpenForm = (event = null, options = {}) =>
            appCommands?.dispatch?.(
                'brews.openForm',
                { event, options },
                { source: 'container.brewsOpenForm' }
            );
        const dataService = createDataService({
            db,
            collection,
            collectionGroup,
            doc,
            setDoc,
            addDoc,
            updateDoc,
            deleteDoc,
            getDoc,
            getDocs,
            getDocsFromServer,
            runTransaction,
            getDocsFromCache,
            arrayUnion,
            arrayRemove,
            onSnapshot,
            query,
            where,
            orderBy,
            limit,
            startAfter,
            writeBatch,
            deleteField
        });
        const aiSettings = createAiSettingsStore({
            dataService,
            getCurrentUser: () => getCurrentUserState()
        });
        // Graphs belong to whoever's brews are on screen: the user's own, or a friend's.
        const brewGraphs = createBrewGraphStore({
            dataService,
            getOwnerUid: () => {
                const view = getCurrentViewState();
                return view && view !== 'mine' ? view : getCurrentUserState()?.uid || null;
            }
        });
        const homeSnapshot = createHomeSnapshotStore({
            dataService,
            getCurrentUser: () => getCurrentUserState()
        });
        const storageService = createStorageService({
            getStorageInstance,
            loadStorageApi
        });
        const functionsService = createFunctionsService({
            getFunctionsInstance,
            loadFunctionsApi
        });
        const resolveMessagingApi = async () => loadMessagingApi();
        const pushNotifications = createPushNotificationsModule({
            dataService,
            messagingApi: {
                app: firebaseApp,
                getMessaging: async (...args) => {
                    const { getMessaging } = await resolveMessagingApi();
                    return getMessaging(...args);
                },
                getToken: async (...args) => {
                    const { getToken } = await resolveMessagingApi();
                    return getToken(...args);
                },
                deleteToken: async (...args) => {
                    const { deleteToken } = await resolveMessagingApi();
                    return deleteToken(...args);
                },
                onMessage: async (...args) => {
                    const { onMessage } = await resolveMessagingApi();
                    return onMessage(...args);
                },
                isSupported: async (...args) => {
                    const { isSupported } = await resolveMessagingApi();
                    return isSupported(...args);
                }
            },
            getCurrentUser: () => getCurrentUserState(),
            getNotificationPreferences: () => getNotificationPreferencesState(),
            vapidKey: WEB_PUSH_VAPID_KEY,
            showToast
        });
        const createE2EBrewsRepo = () => {
            let e2eIdCounter = 1;
            const { computeBeansLeft } = createBeansStockServiceModule();
            // The seeded repository has no Firestore snapshot callbacks.
            const publishBrews = (rows) => {
                setCoffeesState(rows);
                setBeansState(getBeansState().map(bag => ({
                    ...bag, beansLeft: computeBeansLeft(bag, rows)
                })));
                renderTable();
            };
            const nextId = (prefix) => `${prefix}-${Date.now()}-${e2eIdCounter++}`;
            const requireUid = () => {
                const uid = getCurrentUserState()?.uid;
                if (!uid) throw new Error('User not signed in');
                return uid;
            };
            const applyDraft = (payload, { newType, newBag, bagPatch }) => {
                if (newType) setCoffeeTypesState([...getCoffeeTypesState(), { id: newType.id, ...newType.data }]);
                if (newBag) setBeansState([...getBeansState(), { id: payload.beanId, ...newBag }]);
                if (bagPatch) setBeansState(getBeansState().map((item) => item.id === payload.beanId ? { ...item, ...bagPatch } : item));
            };
            return {
                reserveId: nextId,
                readBrew: async id => getCoffeesState().find(item => item.id === id),
                addBean: async (payload) => {
                    requireUid();
                    const id = nextId('bean');
                    setBeansState([...getBeansState(), { id, ...payload }]);
                    return id;
                },
                addCoffee: async (payload, options = {}) => {
                    requireUid();
                    const id = options.id || nextId('brew');
                    if (getCoffeesState().some((item) => item.id === id)) return id;
                    applyDraft(payload, options);
                    publishBrews([...getCoffeesState(), { id, ...payload }]);
                    return id;
                },
                addCoffeeType: async (payload) => {
                    requireUid();
                    const id = nextId('coffee-type');
                    setCoffeeTypesState([...getCoffeeTypesState(), { id, ...payload }]);
                    return id;
                },
                deleteCoffee: async (id) => {
                    requireUid();
                    publishBrews(getCoffeesState().filter((item) => item.id !== id));
                },
                updateBean: async (id, patch) => {
                    requireUid();
                    setBeansState(getBeansState().map((item) => (item.id === id ? { ...item, ...patch } : item)));
                },
                updateCoffee: async (id, patch, options = {}) => {
                    requireUid();
                    applyDraft(patch, options);
                    publishBrews(getCoffeesState().map((item) => (item.id === id ? { ...item, ...patch } : item)));
                }
            };
        };

        const brewsRepo = isE2ESeedMode
            ? createE2EBrewsRepo()
            : createBrewsRepo({
                  dataService,
                  stockRepo: createBeansStockRepoModule({ dataService }),
                  onCommitted: (...args) => onBrewCommitted(...args),
                  onArchive: async (beanId) => {
                      showAutoArchiveToast(beanId);
                      await appCommands?.dispatch?.('pin.autoUnpinClosedBagsIfEnabled', { beanIds: [beanId] });
                  },
                  getCurrentUser: () => getCurrentUserState()
              });
        const brewDrafts = createBrewDrafts({
            repo: brewsRepo, getUid: () => getCurrentUserState()?.uid, openAppConfirm, showToast
        });
        const authService = createAuthService({
            auth,
            provider,
            signInWithPopup,
            signOut
        });
        const {
            clearSearch,
            getFilterLabel,
            updateBrewSortIcons,
            sortBy,
            openFilterMenu,
            applyFilter,
            clearAllFilters,
            renderActiveFilters,
            toggleQuickFilter,
            setBrewsTableStatePresetApi,
            openQuickFilterValues,
            applyFilterFromQuick,
            getFilteredCoffees,
            getTempBadge,
            refreshTableData,
            renderTable: renderTableImmediate,
            loadMoreBrews,
            columnPreferencesKey,
            loadColumnPreferencesFromStorage,
            saveColumnPreferencesToStorage,
            openBrewsTablePrefs,
            hideBrewsTablePrefsModal
        } = createBrewsTableCoordinator({
            tableDeps: {
                getCoffees: () => getCoffeesState(),
                getBeans: () => getBeansState(),
                getCoffeeTypes: () => getCoffeeTypesState(),
                getGasItems: () => getGasItemsState(),
                getCurrentView: () => getCurrentViewState(),
                getCurrentSort: () => getCurrentSortState(),
                setCurrentSort: (value) => setCurrentSortState(value),
                getActiveFilters: () => getActiveFiltersState(),
                setActiveFilters: (value) => setActiveFiltersState(value),
                getDisplayedBrewsCount: () => getDisplayedBrewsCountState(),
                setDisplayedBrewsCount: (value) => setDisplayedBrewsCountState(value),
                getBrewsPerPage: () => BREWS_PER_PAGE,
                getColumnDefs: () => columnDefs,
                getColumnPreferences: () => getColumnPreferencesState(),
                setColumnPreferences: (value) => setColumnPreferencesState(value),
                getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
                getCoffeeTypeDisplay: (...args) => getCoffeeTypeDisplay(...args),
                getCoffeeTypeForBrew: (...args) => getCoffeeTypeForBrew(...args),
                getStarDisplay,
                formatBeanOpenedDate,
                formatTime,
                dispatchCommand: (commandName, payload) =>
                    appCommands?.dispatch?.(
                        commandName,
                        payload,
                        { source: 'brews.table' }
                    ),
                changeView: (...args) => changeView(...args)
            },
            tablePrefDeps: {
                columnDefs,
                getColumnPreferences: () => getColumnPreferencesState(),
                setColumnPreferences: (value) => setColumnPreferencesState(value)
            }
        });
        const renderTable = (...args) => renderTableImmediate(...args);
        const {
            toggleBrewsTableStateMenu,
            closeBrewsTableStateMenu,
            saveCurrentBrewsTableState,
            saveBrewsTableStatePresetByName,
            loadBrewsTableStatePreset,
            deleteBrewsTableStatePreset,
            listBrewsTableStatePresets
        } = createBrewsTableStatePresetsModule({
            getCurrentUser: () => getCurrentUserState(),
            dataService,
            getCurrentSort: () => getCurrentSortState(),
            setCurrentSort: (value) => setCurrentSortState(value),
            getActiveFilters: () => getActiveFiltersState(),
            setActiveFilters: (value) => setActiveFiltersState(value),
            getCurrentView: () => getCurrentViewState(),
            setDisplayedBrewsCount: (value) => setDisplayedBrewsCountState(value),
            getBrewsPerPage: () => BREWS_PER_PAGE,
            renderTable: (...args) => renderTable(...args),
            renderActiveFilters: (...args) => renderActiveFilters(...args),
            updateBrewSortIcons: (...args) => updateBrewSortIcons(...args)
        });
        setBrewsTableStatePresetApi({
            list: (...args) => listBrewsTableStatePresets(...args),
            saveByName: (...args) => saveBrewsTableStatePresetByName(...args),
            load: (...args) => loadBrewsTableStatePreset(...args),
            remove: (...args) => deleteBrewsTableStatePreset(...args)
        });

        const applyAnimationClass = (enabled) => {
            document.documentElement.classList.toggle('no-animations', !enabled);
        };
        const applyAnimationPreference = () => {
            applyAnimationClass(!!getPinnedBrewsPreferencesState()?.animationsEnabled);
        };

        let preferencesModulePromise = null;
        const ensurePreferencesModule = async () => {
            if (!preferencesModulePromise) {
                preferencesModulePromise = (async () => {
                    const { createBrewsPreferencesModule } = await import('../../features/preferences/preferences.js');
                    return createBrewsPreferencesModule({
                        getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
                        setPinnedBrewsPreferences: (value) => setPinnedBrewsPreferencesState(value),
                        getNotificationPreferences: () => getNotificationPreferencesState(),
                        setNotificationPreferences: (value) => setNotificationPreferencesState(value),
                        getIntegrationPreferences: () => getIntegrationPreferencesState(),
                        setIntegrationPreferences: (value) => setIntegrationPreferencesState(value),
                        getCurrentUser: () => getCurrentUserState(),
                        dataService,
                        aiSettings,
                        applyAnimationClass: (...args) => applyAnimationClass(...args),
                        renderTable: (...args) => renderTable(...args),
                        renderPinnedTiles: (...args) => renderPinnedTiles(...args),
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'preferences' }),
                        openAppConfirm,
                        showAutoPinToast,
                        onPinnedBrewsPreferencesChanged: () => {
                            const currentCard = getCurrentCardCoffeeState();
                            if (currentCard) updateCoffeeCardActionMenu?.(currentCard);
                            renderCoffeeTypesTable?.();
                            renderGasTable?.();
                        },
                        onNotificationPreferencesChanged: async (nextPrefs = null, options = {}) => {
                            try {
                                return await pushNotifications.handlePreferencesChanged(nextPrefs, options);
                            } catch (error) {
                                console.error('Failed applying push notification preference change:', error);
                                return { ok: false, reason: 'error', error: error?.message || String(error) };
                            }
                        }
                    });
                })();
            }
            return preferencesModulePromise;
        };

        const openPreferences = (...args) => 
            Promise.all([ensurePreferencesMounted(), ensurePreferencesModule()])
                .then(([, module]) => module.openPreferences(...args));

        const {
            autoPinOpenBagsIfEnabled,
            autoUnpinClosedBagsIfEnabled
        } = createBrewsPinAutopinModule({
            getCurrentUser: () => getCurrentUserState(),
            getBeans: () => getBeansState(),
            getCoffees: () => getCoffeesState(),
            getBeanCalculatedStock: (...args) => getBeanCalculatedStock(...args),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            dataService
        });

        let coffeeScale = null;
        let scalesFeature = null;
        let scalesFeaturePromise = null;
        const ensureScalesFeature = async () => {
            console.log('[ensureScalesFeature] called, already loaded:', !!scalesFeature);
            if (scalesFeature) return scalesFeature;
            if (!scalesFeaturePromise) {
                scalesFeaturePromise = (async () => {
                    console.log('[ensureScalesFeature] importing scales modules...');
                    const [{ initCoffeeScale }, { createScaleModalsModule }, { DeviceManager }] = await Promise.all([
                        import('../../features/scales/scales.js'),
                        import('../../features/scales/scales-modals.js'),
                        import('../../features/devices/device-manager.js')
                    ]);
                    console.log('[ensureScalesFeature] modules imported, initCoffeeScale:', typeof initCoffeeScale);
                    const scaleModals = createScaleModalsModule({
                        getCoffeeScale: () => coffeeScale
                    });
                    let _dmPromise = null;
                    const getDeviceManager = () => {
                        if (!_dmPromise) {
                            _dmPromise = import('../../features/devices/device-manager.js').then(m => m.DeviceManager);
                        }
                        return _dmPromise;
                    };
                    coffeeScale = initCoffeeScale({
                        openScaleModal: () => {
                            // Open the new multi-device connect modal
                            return openConnectDevicesModal();
                        },
                        onTimerStateChange: (running) => {
                            void getDeviceManager().then(dm => running ? dm.startCapture() : dm.stopCapture());
                        },
                        onCaptureReset: () => {
                            void getDeviceManager().then(dm => dm.resetCapture());
                        },
                        deviceManager: DeviceManager,
                    });
                    console.log('[ensureScalesFeature] coffeeScale created, renderGraphTo:', typeof coffeeScale?.renderGraphTo);
                    scalesFeature = {
                        ...scaleModals,
                        coffeeScale
                    };
                    return scalesFeature;
                })().catch((error) => {
                    console.error('[ensureScalesFeature] FAILED:', error);
                    scalesFeaturePromise = null;
                    throw error;
                });
            }
            return scalesFeaturePromise;
        };
        const openCoffeeScaleModal = (...args) =>
            ensureScalesFeature().then((feature) => feature.openCoffeeScaleModal(...args));
        const closeCoffeeScaleModal = (...args) => {
            document.getElementById('coffeeScaleModal')?.classList.add('hidden');
            if (!scalesFeaturePromise) return;
            void ensureScalesFeature().then((feature) => feature.closeCoffeeScaleModal(...args));
        };
        const openConnectScaleModal = (...args) =>
            ensureScalesFeature().then((feature) => feature.openConnectScaleModal(...args));
        const closeConnectScaleModal = (...args) => {
            document.getElementById('connectScaleModal')?.classList.add('hidden');
            if (!scalesFeaturePromise) return;
            void ensureScalesFeature().then((feature) => feature.closeConnectScaleModal(...args));
        };

        // --- Devices Feature (multi-BLE) ---
        let devicesFeature = null;
        let devicesFeaturePromise = null;
        const ensureDevicesFeature = async () => {
            if (devicesFeature) return devicesFeature;
            if (!devicesFeaturePromise) {
                devicesFeaturePromise = (async () => {
                    await ensureDevicesMounted();
                    const {
                        openDeviceTroubleshootModal: _openDeviceTroubleshootModal,
                        closeDeviceTroubleshootModal: _closeDeviceTroubleshootModal,
                        openConnectDevicesModal: _openConnectDevicesModal,
                        closeConnectDevicesModal: _closeConnectDevicesModal,
                        switchDeviceTab: _switchDeviceTab,
                        connectDevice: _connectDevice,
                        tareDevice: _tareDevice,
                        toggleDeviceTimer: _toggleDeviceTimer,
                        resetDeviceTimer: _resetDeviceTimer,
                        initDeviceListeners,
                        syncAllDeviceIndicators: _syncAllDeviceIndicators
                    } = await import('../../features/devices/devices-modals.js');
                    initDeviceListeners();
                    devicesFeature = {
                        openDeviceTroubleshootModal: _openDeviceTroubleshootModal,
                        closeDeviceTroubleshootModal: _closeDeviceTroubleshootModal,
                        openConnectDevicesModal: _openConnectDevicesModal,
                        closeConnectDevicesModal: _closeConnectDevicesModal,
                        switchDeviceTab: _switchDeviceTab,
                        connectDevice: _connectDevice,
                        tareDevice: _tareDevice,
                        toggleDeviceTimer: _toggleDeviceTimer,
                        resetDeviceTimer: _resetDeviceTimer,
                        syncAllDeviceIndicators: _syncAllDeviceIndicators
                    };
                    return devicesFeature;
                })().catch((error) => {
                    devicesFeaturePromise = null;
                    throw error;
                });
            }
            return devicesFeaturePromise;
        };
        const openDeviceTroubleshootModal = (...args) =>
            ensureDevicesFeature().then((f) => f.openDeviceTroubleshootModal(...args));
        const closeDeviceTroubleshootModal = (...args) => {
            document.getElementById('deviceTroubleshootModal')?.classList.add('hidden');
            if (!devicesFeaturePromise) return;
            void ensureDevicesFeature().then((f) => f.closeDeviceTroubleshootModal(...args));
        };
        const openConnectDevicesModal = (...args) =>
            ensureDevicesFeature().then((f) => f.openConnectDevicesModal(...args));
        const closeConnectDevicesModal = (...args) => {
            document.getElementById('connectDevicesModal')?.classList.add('hidden');
            if (!devicesFeaturePromise) return;
            void ensureDevicesFeature().then((f) => f.closeConnectDevicesModal(...args));
        };
        const switchDeviceTab = (...args) =>
            ensureDevicesFeature().then((f) => f.switchDeviceTab(...args));
        const connectDevice = (...args) =>
            ensureDevicesFeature().then((f) => f.connectDevice(...args));
        const tareDevice = (...args) =>
            ensureDevicesFeature().then((f) => f.tareDevice(...args));
        const toggleDeviceTimer = (...args) =>
            ensureDevicesFeature().then((f) => f.toggleDeviceTimer(...args));
        const resetDeviceTimer = (...args) =>
            ensureDevicesFeature().then((f) => f.resetDeviceTimer(...args));

        let bgRemovalModulePromise = null;
        const ensureBgRemovalModule = async () => {
            if (!bgRemovalModulePromise) {
                bgRemovalModulePromise = (async () => {
                    const { createBgRemovalModule } = await import('../../features/ai-import/bg-removal.js');
                    return createBgRemovalModule({
                        getIntegrationPreferences: () => getIntegrationPreferencesState()
                    });
                })();
            }
            return bgRemovalModulePromise;
        };
        const removeCoffeeImageBackground = (...args) =>
            ensureBgRemovalModule().then((module) => module.removeCoffeeImageBackground(...args));

        let aiImportModulePromise = null;
        const ensureAiImportModule = async () => {
            if (!aiImportModulePromise) {
                aiImportModulePromise = (async () => {
                    const { createAiImportModule } = await import('../../features/ai-import/ai-import.js');
                    return createAiImportModule({
                        aiSettings,
                        imageCompression,
                        getCurrentUser: () => getCurrentUserState(),
                        toggleForm: (...args) => toggleForm(...args),
                        dataService,
                        storageService,
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'ai-import' }),
                        getCoffeeTypes: () => getCoffeeTypesState(),
                        setCoffeeTypes: (value) => setCoffeeTypesState(value),
                        removeCoffeeImageBackground: (...args) => removeCoffeeImageBackground(...args),
                        openCoffeeTypeCard: (...args) => openCoffeeTypeCard(...args),
                        enterCoffeeTypeEditMode: (...args) => enterCoffeeTypeEditMode(...args),
                        functionsService,
                        cancelBeanEditMode: (...args) => cancelBeanEditMode(...args),
                        cancelCoffeeTypeEditMode: (...args) => cancelCoffeeTypeEditMode(...args)
                    });
                })();
            }
            return aiImportModulePromise;
        };

        const triggerAIScan = (...args) => ensureAiImportModule().then((module) => module.triggerAIScan(...args));
        const toggleAiMenu = (...args) => ensureAiImportModule().then((module) => module.toggleAiMenu(...args));
        const toggleBeansAiMenu = (...args) => ensureAiImportModule().then((module) => module.toggleBeansAiMenu(...args));
        const toggleCoffeeTypesAiMenu = (...args) => ensureAiImportModule().then((module) => module.toggleCoffeeTypesAiMenu(...args));
        const triggerBeansAIScan = (...args) => ensureAiImportModule().then((module) => module.triggerBeansAIScan(...args));
        const triggerCoffeeTypesAIScan = (...args) => ensureAiImportModule().then((module) => module.triggerCoffeeTypesAIScan(...args));
        const triggerAIUrl = (...args) => ensureAiImportModule().then((module) => module.triggerAIUrl(...args));
        const triggerBeansAIUrl = (...args) => ensureAiImportModule().then((module) => module.triggerBeansAIUrl(...args));
        const triggerCoffeeTypesAIUrl = (...args) => ensureAiImportModule().then((module) => module.triggerCoffeeTypesAIUrl(...args));
        const handleAIFile = (...args) => ensureAiImportModule().then((module) => module.handleAIFile(...args));
        const uploadPendingCoffeeTypeImage = (...args) =>
            ensureAiImportModule().then((module) => module.uploadPendingCoffeeTypeImage(...args));
        const takePendingAIBagPrice = () =>
            ensureAiImportModule().then((module) => module.takePendingAIBagPrice());
        const clearPendingAIBeanImageFile = (...args) => {
            void ensureAiImportModule().then((module) => module.clearPendingAIBeanImageFile(...args));
        };
        const handleBeansAIFile = (...args) => ensureAiImportModule().then((module) => module.handleBeansAIFile(...args));
        const handleCoffeeTypesAIFile = (...args) =>
            ensureAiImportModule().then((module) => module.handleCoffeeTypesAIFile(...args));

        const { triggerAIProfile, showSavedAIProfile } = createStatsAiProfileModule({
            aiSettings,
            dataService,
            getCurrentStatsData: () => getCurrentStatsDataState(),
            getCurrentUser: () => getCurrentUserState()
        });
        let refreshBrewGearSelectors = () => {};

        const {
            googleLogin,
            googleLogout,
            refreshBrewArchive,
            onBrewCommitted,
            initUserData,
            applyLocalHomeSnapshot,
            markOnboardingSeen,
            changeView,
            ensureGasListenerForCurrentView,
            initNotificationListener,
            setOutgoingFriendRequestsProcessor,
            clearViewSubscriptions,
            clearNotificationSubscription
        } = createSessionAuthViewModule({
            authService,
            dataService,
            getCurrentUser: () => getCurrentUserState(),
            setCurrentView: (value) => setCurrentViewState(value),
            syncFriendViewSelectValues: (...args) => syncFriendViewSelectValues(...args),
            getUnsubscribeData: () => getUnsubscribeDataState(),
            setUnsubscribeData: (value) => setUnsubscribeDataState(value),
            getUnsubscribeBeans: () => getUnsubscribeBeansState(),
            setUnsubscribeBeans: (value) => setUnsubscribeBeansState(value),
            getUnsubscribeCoffeeTypes: () => getUnsubscribeCoffeeTypesState(),
            setUnsubscribeCoffeeTypes: (value) => setUnsubscribeCoffeeTypesState(value),
            getUnsubscribeGas: () => getUnsubscribeGasState(),
            setUnsubscribeGas: (value) => setUnsubscribeGasState(value),
            getUnsubscribeNotifications: () => getUnsubscribeNotificationsState(),
            setUnsubscribeNotifications: (value) => setUnsubscribeNotificationsState(value),
            setHasLoadedBrews: (value) => setHasLoadedBrewsState(value),
            setHasLoadedBeans: (value) => setHasLoadedBeansState(value),
            toggleForm: (...args) => toggleForm(...args),
            getCurrentSort: () => getCurrentSortState(),
            setCoffees: (value) => setCoffeesState(value),
            getCoffees: () => getCoffeesState(),
            // The live listeners replace whole lists; keep an unsaved new item (a draft, see
            // draft-items.js) that is open in its card. An empty list (sign-out, reset) drops it.
            setBeans: (value) => setBeansState(keepDrafts(value, getBeansState())),
            setCoffeeTypes: (value) => setCoffeeTypesState(keepDrafts(value, getCoffeeTypesState())),
            setGasItems: (value) => setGasItemsState(keepDrafts(value, getGasItemsState())),
            renderPinnedTiles: (...args) => renderPinnedTiles(...args),
            renderTable: (...args) => renderTable(...args),
            updateAutocompleteLists: (...args) => updateAutocompleteLists(...args),
            updateBeanDropdown: (...args) => {
                updateBeanDropdown(...args);
                // Bags can arrive after a brew card was put in edit mode (stale startup cache,
                // a bag made on another device); refresh its bag list without losing the choice.
                const quickEditSelect = document.getElementById('quickEditBeanId');
                if (quickEditSelect && !document.getElementById('coffeeCardQuickEdit')?.classList.contains('hidden')) {
                    populateBrewQuickEditBeanOptions(quickEditSelect.value);
                }
            },
            renderBeansTable: (...args) => renderBeansTable(...args),
            updateCoffeeTypeSelectors: (...args) => updateCoffeeTypeSelectors(...args),
            renderCoffeeTypesTable: (...args) => renderCoffeeTypesTable(...args),
            renderGasTable: (...args) => renderGasTable(...args),
            getColumnPreferencesKey: () => columnPreferencesKey,
            getColumnPreferences: () => getColumnPreferencesState(),
            loadColumnPreferencesFromStorage: (...args) => loadColumnPreferencesFromStorage(...args),
            saveColumnPreferencesToStorage: (...args) => saveColumnPreferencesToStorage(...args),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            setPinnedBrewsPreferences: (value) => setPinnedBrewsPreferencesState(value),
            applyAnimationPreference: (...args) => applyAnimationPreference(...args),
            setIsPublic: (value) => setIsPublicState(value),
            updatePublicToggleUI: (...args) => updatePublicToggleUI(...args),
            getCoffeeScale: () => coffeeScale,
            refreshBrewGearSelectors: () => refreshBrewGearSelectors(),
            getLastGalleryVisit: () => getLastGalleryVisitState(),
            setLastGalleryVisit: (value) => setLastGalleryVisitState(value),
            getNotificationPreferences: () => getNotificationPreferencesState(),
            setNotificationPreferences: (value) => setNotificationPreferencesState(value),
            getIntegrationPreferences: () => getIntegrationPreferencesState(),
            setIntegrationPreferences: (value) => setIntegrationPreferencesState(value),
            homeSnapshot
        });

        const {
            openHelp,
            closeHelp,
            openAbout,
            closeAbout,
            openEasterEgg,
            closeEasterEgg,
            closeMenus,
            initGlobalCloseHandlers,
            toggleMainMenu,
            handleEscapeKey
        } = createUiShellModule({
            persistOnboardingSeen: () => markOnboardingSeen(),
            closeModal: (...args) => closeModal(...args),
            closeCardGraphModal: (...args) => closeCardGraphModal(...args),
            closeCoffeeCard: (...args) => closeCoffeeCard(...args),
            closeStats: (...args) => closeStats(...args),
            closeImportExportModal: (...args) => closeImportExportModal(...args),
            closeUploadModal: (...args) => closeUploadModal(...args),
            closeCoffeeTypeCard: (...args) => closeCoffeeTypeCard(...args),
            closeBeanCard: (...args) => closeBeanCard(...args),
            closeGasCard: (...args) => closeGasCard(...args),
            closeLightbox: (...args) => closeLightbox?.(...args),
            closeCoffeeTypes: (...args) => closeCoffeeTypes(...args),
            closeBeans: (...args) => closeBeans(...args),
            closeGasList: (...args) => closeGasList(...args),
            closeCoffeeScaleModal: (...args) => closeCoffeeScaleModal(...args),
            closeConnectScaleModal: (...args) => closeConnectScaleModal(...args)
        });
        initGlobalCloseHandlers();

        const {
            updateBeanDropdown,
            updateCoffeeTypeSelectors,
            fillBeanDetails,
            updateAutocompleteLists
        } = createBrewFormLookupModule({
            getBeans: () => getBeansState(),
            getCoffeeTypes: () => getCoffeeTypesState(),
            getGasItems: () => getGasItemsState(),
            getBeanCoffeeTypeDisplay: (...args) => getBeanCoffeeTypeDisplay(...args),
            updateCoffeeDetailsTitle: (...args) => updateCoffeeDetailsTitle(...args)
        });

        const parseNum = (v) => (v === '' || v === null || isNaN(v)) ? null : parseFloat(v);
        const getChart = () => ensureChartJs();
        const getHtml2canvas = () => ensureHtml2Canvas();
        let graphModalsMountPromise = null;
        const ensureGraphModalsMounted = async () => {
            if (typeof document === 'undefined') return false;
            if (document.getElementById('cardGraphModal')) return true;
            if (!graphModalsMountPromise) {
                graphModalsMountPromise = (async () => {
                    const mountTarget = document.getElementById('graphModalsMount');
                    if (!mountTarget) return false;
                    const { mountGraphModalsView } = await import('../../features/graph-modals/graph-modals.mount.js');
                    await mountGraphModalsView();
                    return true;
                })().catch((error) => {
                    graphModalsMountPromise = null;
                    console.error('Failed to mount graph modals on demand:', error);
                    return false;
                });
            }
            return graphModalsMountPromise;
        };
        const {
            bindMethodOtherChangeListener,
            openSelectedBeanForEdit,
            toggleDrinkOther,
            toggleMethodOther
        } = createBrewFormActionsModule({
            dispatchCommand: (commandName, payload, meta) =>
                appCommands?.dispatch?.(commandName, payload, meta),
            applyGraphTogglePrefsForMethod: () => coffeeScale?.applyGraphTogglePrefsForMethod?.()
        });
        bindMethodOtherChangeListener();
        const {
            getBeanCalculatedStock,
            showAutoArchiveToast,
            closeAutoArchiveToast,
            handleAutoArchiveToastAction,
            showCoffeeTypeCreatedToast,
            closeCoffeeTypeCreatedToast,
            showBeanCreatedToast,
            closeBeanCreatedToast,
            handleBeanCreatedToastAction,
            showBrewsForBean,
            showCoffeeForBean,
            openBrewWithBean,
            setBeanEditCoffeeTypeFieldState,
            applyBeanEditCoffeeType,
            enterBeanEditMode,
            openCoffeeFromBeanEdit,
            cancelBeanEditMode,
            saveBeanCardEdits,
            updateBeanCardActionButtons,
            updateBeanCardNav,
            openCard: openBeanCardImpl,
            openCardWithOrder: openBeanCardWithOrderImpl,
            navigateBeanCard,
            closeBeanCard,
            closeBeanCardMenu,
            triggerBeanPhoto,
            openBeanPhoto,
            removeBeanPhoto,
            handleBeanPhoto,
            openBeans,
            closeBeans,
            setBeansSearch,
            clearBeansSearch,
            toggleBeansQuickFilter,
            openBeansQuickFilterValues,
            applyBeansFilterFromQuick,
            clearBeansFilters,
            renderBeansActiveFilters,
            setBeansSort,
            updateBeansSortIcons,
            getFilteredSortedBeans,
            renderBeansTable,
            createBeanFromModal,
            saveBeanPrice,
            saveBeanStock,
            toggleBeanArchive,
            toggleBeanFrozen,
            openNewBag,
            deleteBean,
            saveBeanRoastDate,
            saveBeanOpenedDate,
            saveBeanFrozenDate
        } = createBeansController({
            dataService,
            storageService,
            imageCompression,
            appCommands,
            appEvents,
            ensureCardMounted: ensureBeansCardMounted,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getCoffees: () => getCoffeesState(),
            getBeans: () => getBeansState(),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            setBeansState: (value) => setBeansState(value),
            getCoffeeTypes: () => getCoffeeTypesState(),
            getBeansSearch: () => getBeansSearchState(),
            setBeansSearchState: (value) => setBeansSearchRuntimeState(value),
            getBeansFilters: () => getBeansFiltersState(),
            setBeansFiltersState: (value) => setBeansFiltersRuntimeState(value),
            getBeansSortKey: () => getBeansSortKeyState(),
            setBeansSortKeyState: (value) => setBeansSortKeyRuntimeState(value),
            getBeansSortDir: () => getBeansSortDirState(),
            setBeansSortDirState: (value) => setBeansSortDirRuntimeState(value),
            getHasLoadedBeans: () => getHasLoadedBeansState(),
            getHasLoadedBrews: () => getHasLoadedBrewsState(),
            getCurrentBeanCardId: () => getCurrentBeanCardIdState(),
            setCurrentBeanCardId: (value) => setCurrentBeanCardIdState(value),
            getRoastBadge,
            getBeanCoffeeTypeDisplay: (...args) => getBeanCoffeeTypeDisplay(...args),
            getCoffeeTypeForBean: (...args) => getCoffeeTypeForBean(...args),
            updateCoffeeTypeSelectors: (...args) => updateCoffeeTypeSelectors(...args),
            openAppConfirm,
            openLightbox: (...args) => openLightbox?.(...args)
        });
        // --- Coffee Management Functions ---
        const {
            openCoffeeTypes,
            closeCoffeeTypes,
            createCoffeeTypeFromModal,
            cloneCoffeeTypeToMine,
            openCoffeeTypeShopUrl,
            openNewBagForCoffeeType,
            showBeansForCoffeeType,
            showBrewsForCoffeeType,
            updateCoffeeTypeCardNav,
            navigateCoffeeTypeCard,
            showBeansForCoffeeTypeFromTable,
            showBrewsForCoffeeTypeFromTable,
            openNewBagForCoffeeTypeFromTable,
            openCoffeeTypeFromTableEdit,
            deleteCoffeeTypeFromTable,
            deleteCoffeeType,
            triggerCoffeeTypePhoto,
            openCoffeeTypePhoto,
            removeCoffeeTypePhoto,
            replaceCoffeeTypePhotoWithBackgroundRemoved,
            handleCoffeeTypePhoto,
            openCoffeeTypeCard,
            closeCoffeeTypeCard,
            enterCoffeeTypeEditMode,
            cancelCoffeeTypeEditMode,
            saveCoffeeTypeEdits,
            closeCoffeeTypeCardMenu,
            setCoffeeTypesSearch,
            clearCoffeeTypesSearch,
            toggleCoffeeTypesQuickFilter,
            openCoffeeTypesQuickFilterValues,
            applyCoffeeTypesFilterFromQuick,
            clearCoffeeTypesFilters,
            renderCoffeeTypesActiveFilters,
            setCoffeeTypesSort,
            updateCoffeeTypesSortIcons,
            getFilteredSortedCoffeeTypes,
            renderCoffeeTypesTable
        } = createCoffeesController({
            dataService,
            storageService,
            imageCompression,
            removeCoffeeImageBackground: (...args) => removeCoffeeImageBackground(...args),
            appCommands,
            appEvents,
            ensureCardMounted: ensureCoffeeTypeCardMounted,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getCurrentCoffeeTypeId: () => getCurrentCoffeeTypeIdState(),
            setCurrentCoffeeTypeId: (value) => setCurrentCoffeeTypeIdState(value),
            getCoffees: () => getCoffeesState(),
            getCoffeeTypes: () => getCoffeeTypesState(),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            setCoffeeTypesState: (value) => setCoffeeTypesState(value),
            getCoffeeTypesSearch: () => getCoffeeTypesSearchState(),
            setCoffeeTypesSearchState: (value) => setCoffeeTypesSearchRuntimeState(value),
            getCoffeeTypesFilters: () => getCoffeeTypesFiltersState(),
            setCoffeeTypesFiltersState: (value) => setCoffeeTypesFiltersRuntimeState(value),
            getCoffeeTypesSortKey: () => getCoffeeTypesSortKeyState(),
            setCoffeeTypesSortKeyState: (value) => setCoffeeTypesSortKeyRuntimeState(value),
            getCoffeeTypesSortDir: () => getCoffeeTypesSortDirState(),
            setCoffeeTypesSortDirState: (value) => setCoffeeTypesSortDirRuntimeState(value),
            getBeans: () => getBeansState(),
            setBeansState: (value) => setBeansState(value),
            getStarDisplay,
            openAppConfirm,
            updateCoffeeTypeSelectors,
            renderPinnedTiles: () => renderPinnedTiles(),
            openLightbox: (...args) => openLightbox?.(...args)
        });

        const {
            createGasItemFromModal,
            openGasList,
            closeGasList,
            setGasSearch,
            clearGasSearch,
            toggleGasQuickFilter,
            openGasQuickFilterValues,
            applyGasFilterFromQuick,
            clearGasFilters,
            renderGasActiveFilters,
            setGasSort,
            updateGasSortIcons,
            getFilteredSortedGasItems,
            renderGasTable,
            updateGasCardNav,
            openGasCard,
            closeGasCard,
            enterGasEditMode,
            cancelGasEditMode,
            saveGasEdits,
            toggleGasArchive,
            deleteGasItem,
            navigateGasCard,
            openGasFromTableEdit,
            openGasMergeFromTable,
            toggleGasArchiveFromTable,
            deleteGasFromTable,
            triggerGasPhoto,
            openGasPhoto,
            removeGasPhoto,
            handleGasPhoto,
            closeGasCardMenu,
            openGasMergeModal,
            closeGasMergeModal,
            mergeGasItem,
            openGasBulkAddModal,
            closeGasBulkAddModal,
            openGasBulkAddFromTable,
            bulkAddGearToBrews,
            showBrewsForGear
        } = createGasController({
            dataService,
            storageService,
            imageCompression,
            appCommands,
            appEvents,
            ensureCardMounted: ensureGasCardMounted,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            getCurrentGasId: () => getCurrentGasIdState(),
            setCurrentGasId: (value) => setCurrentGasIdState(value),
            getGasItems: () => getGasItemsState(),
            setGasItemsState: (value) => setGasItemsState(value),
            getGasSearch: () => getGasSearchState(),
            setGasSearchState: (value) => setGasSearchRuntimeState(value),
            getGasFilters: () => getGasFiltersState(),
            setGasFiltersState: (value) => setGasFiltersRuntimeState(value),
            getGasSortKey: () => getGasSortKeyState(),
            setGasSortKeyState: (value) => setGasSortKeyRuntimeState(value),
            getGasSortDir: () => getGasSortDirState(),
            setGasSortDirState: (value) => setGasSortDirRuntimeState(value),
            getCoffees: () => getCoffeesState(),
            setCoffeesState: (value) => {
                setCoffeesState(value);
                void refreshBrewArchive(getCurrentUserState()?.uid);
            },
            openAppConfirm,
            getRefreshBrewGearSelectors: () => refreshBrewGearSelectors,
            openLightbox: (...args) => openLightbox?.(...args),
            onGasUiOpened: () => ensureGasListenerForCurrentView?.()
        });

        const recipesFeature = createRecipesFeature({
            dataService,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getGasItems: () => getGasItemsState(),
            getBrews: () => getCoffeesState(),
            openAppConfirm,
            showToast,
            getCoffeeScale: () => coffeeScale,
            setSelectedBrewGearIds: (...args) => setSelectedBrewGearIds(...args),
            getSelectedBrewGearIds: (...args) => getSelectedBrewGearIds(...args),
            openAddBrew: () => openAddBrewFromPinned(null),
            changeView: (...args) => changeView(...args)
        });
        const { openRecipes, closeRecipes, createRecipeFromModal } = recipesFeature;

        

        const {
            setNotesMode,
            renderScaWheel,
            addScaToNotes,
            resetSca,
            stepTemp,
            updateCoffeeDetailsTitle,
            setCoffeeDetailsCollapsed,
            toggleCoffeeDetails,
            toggleExtractionSection,
            initCoffeeDetailsUi,
            toggleForm,
            handleQuickEditRecipeInput
        } = createBrewFormUiModule({
            getScaData: () => scaData,
            getScaState: () => getScaStateRuntime(),
            setScaState: (value) => setScaStateRuntime(value),
            getCoffeeScale: () => coffeeScale
        });

        const {
            acceptFriendRequest,
            openFriendsModal: openFriendsModalImpl,
            closeModal,
            switchModalTab,
            toggleSocialAccordion,
            togglePublicProfile,
            updatePublicToggleUI,
            copyShareId,
            declineFriendRequest,
            followUser,
            removeBlockedUser,
            removeFollower,
            refreshFriendRequests,
            searchPublicUsers,
            sendFriendRequest,
            unfollowUser,
            syncFriendViewSelectValues,
            updateFriendViewSelectors,
            loadFollowingList,
            loadFollowersList
        } = createSocialCoordinator({
            dataService,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            setCurrentView: (value) => setCurrentViewState(value),
            getFollowing: () => getFollowingState(),
            setFollowingState: (value) => setFollowingRuntimeState(value),
            setFollowersState: (value) => setFollowersRuntimeState(value),
            getIsPublic: () => getIsPublicState(),
            setIsPublicState: (value) => setIsPublicState(value),
            openAppConfirm,
            changeView,
            showToast
        });

        const openFriendsModal = async (...args) => {
            await ensureSocialModalMounted();
            return openFriendsModalImpl(...args);
        };

        setOutgoingFriendRequestsProcessor?.(() => refreshFriendRequests());

        let galleryModulePromise = null;
        const ensureGalleryModule = async () => {
            if (!galleryModulePromise) {
                galleryModulePromise = (async () => {
                    const { createGalleryModule } = await import('../../features/gallery/gallery.js');
                    return createGalleryModule({
                        loadBrewWithGraph: (...args) => brewGraphs.loadBrewWithGraph(...args),
                        copyRecipeToMine: (...args) => recipesFeature.copyRecipeToMine(...args),
                        ensureGalleryMounted,
                        getCurrentUser: () => getCurrentUserState(),
                        getCurrentUploadCoffeeId: () => getCurrentUploadCoffeeIdState(),
                        setCurrentUploadCoffeeId: (value) => setCurrentUploadCoffeeIdState(value),
                        getLastGalleryVisit: () => getLastGalleryVisitState(),
                        setLastGalleryVisit: (value) => setLastGalleryVisitState(value),
                        getCurrentGalleryMode: () => getCurrentGalleryModeState(),
                        setCurrentGalleryMode: (value) => setCurrentGalleryModeState(value),
                        getLastGalleryDoc: () => getLastGalleryDocState(),
                        setLastGalleryDoc: (value) => setLastGalleryDocState(value),
                        getIsGalleryLoading: () => getIsGalleryLoadingState(),
                        setIsGalleryLoading: (value) => setIsGalleryLoadingState(value),
                        getFollowing: () => getFollowingState(),
                        getCoffees: () => getCoffeesState(),
                        getCoffeeTypeDisplay: (brew) => getCoffeeTypeDisplay(brew),
                        getGasItems: () => getGasItemsState(),
                        dataService,
                        storageService,
                        functionsService,
                        imageCompression,
                        getHtml2canvas,
                        openLightbox: (...args) => openLightbox?.(...args),
                        openAppConfirm,
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'gallery' }),
                        openBrewFromMoment: async (brewId, event = null, ownerUid = null) => {
                            const targetId = typeof brewId === 'string' ? brewId.trim() : '';
                            if (!targetId) return;

                            const targetOwnerUid = typeof ownerUid === 'string' ? ownerUid.trim() : '';
                            const currentUserUid = typeof getCurrentUserState()?.uid === 'string' ? getCurrentUserState().uid : '';
                            const targetView = !targetOwnerUid || targetOwnerUid === currentUserUid ? 'mine' : targetOwnerUid;
                            if (getCurrentViewState() !== targetView) {
                                changeView(targetView);
                            }

                            const start = Date.now();
                            const timeoutMs = 3500;
                            while (!getCoffeesState().some((brew) => brew.id === targetId) && Date.now() - start < timeoutMs) {
                                await new Promise((resolve) => setTimeout(resolve, 80));
                            }

                            if (!getCoffeesState().some((brew) => brew.id === targetId)) {
                                showToast('Could not open brew card. Brew is not available in current view.');
                                return;
                            }

                            appCommands?.dispatch?.(
                                'brews.openCard',
                                { id: targetId, event, options: { ownerUid: targetOwnerUid || null } },
                                { source: 'gallery.openBrewFromMoment' }
                            );
                        }
                    });
                })();
            }
            return galleryModulePromise;
        };

        const openUploadModal = (...args) => 
            Promise.all([ensureMediaModalsMounted(), ensureGalleryModule()])
                .then(([, module]) => module.openUploadModal(...args));
        const toggleAllFriends = (...args) => ensureGalleryModule().then((module) => module.toggleAllFriends(...args));
        const closeUploadModal = (...args) => ensureGalleryModule().then((module) => module.closeUploadModal(...args));
        const handlePhotoSubmit = (...args) => ensureGalleryModule().then((module) => module.handlePhotoSubmit(...args));
        const openGallery = (...args) => 
            Promise.all([ensureGalleryMounted(), ensureGalleryModule()])
                .then(([, module]) => module.openGallery(...args));
        const switchGalleryTab = (...args) => ensureGalleryModule().then((module) => module.switchGalleryTab(...args));
        const loadMoreGallery = (...args) => ensureGalleryModule().then((module) => module.loadMoreGallery(...args));
        const renderGalleryGrid = (...args) => ensureGalleryModule().then((module) => module.renderGalleryGrid(...args));
        const deletePhoto = (...args) => ensureGalleryModule().then((module) => module.deletePhoto(...args));

        const {
            openScaWheelLightbox,
            openLightbox,
            closeLightbox,
            showPrevLightboxImage,
            showNextLightboxImage,
            resetLightboxZoom,
            initLightboxListeners
        } = createMediaModalsModule({
            ensureMediaModalsMounted,
        });

        // The brew graph lives in the Extraction section of the brew form. Repeat with "Jump to graph
        // after repeat" scrolls to it and, when it is empty and no scale is connected, opens Connect
        // Devices and starts scale 1 (the Repeat click still counts as the user gesture Bluetooth needs).
        const showBrewGraph = async () => {
            await ensureScalesFeature();
            const panel = document.getElementById('brewGraphPanel');
            if (!panel) return;
            panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
            requestAnimationFrame(() => {
                void appCommands?.dispatch?.('scales.renderGraph', { canvasId: 'graph' }, { source: 'brews.graph' });
            });
            if (coffeeScale?.getCaptureData?.()) return;
            if (coffeeScale?.isConnected?.()) return;
            const { DeviceManager } = await import('../../features/devices/device-manager.js');
            if (DeviceManager.isConnected('scale') || DeviceManager.isConnected('scale2')) return;
            await openConnectDevicesModal({ autoConnectScale: true });
        };

        // --- Statistics Logic ---
        let statsModulePromise = null;
        const ensureStatsModule = async () => {
            if (!statsModulePromise) {
                statsModulePromise = (async () => {
                    const { createStatsModule } = await import('../../features/stats/stats.js');
                    return createStatsModule({
                        getCurrentUser: () => getCurrentUserState(),
                        getCurrentView: () => getCurrentViewState(),
                        getFollowing: () => getFollowingState(),
                        dataService,
                        getCoffeeTypeDisplay: (brew) => getCoffeeTypeDisplay(brew),
                        getBeanCoffeeTypeDisplay: (bean) => getBeanCoffeeTypeDisplay(bean),
                        getCoffeeTypeForBrew: (brew) => getCoffeeTypeForBrew(brew),
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'stats' }),
                        setCurrentStatsData: (value) => setCurrentStatsDataState(value),
                        getCurrentStatsData: () => getCurrentStatsDataState(),
                        setCurrentBeanMeterPeriod: (value) => setCurrentBeanMeterPeriodState(value),
                        getCurrentBeanMeterPeriod: () => getCurrentBeanMeterPeriodState(),
                        getChart
                    });
                })();
            }
            return statsModulePromise;
        };

        // Both show the saved AI profile of the view that is selected afterwards.
        const openStats = (...args) =>
            Promise.all([ensureStatsMounted(), ensureStatsModule()])
                .then(([, module]) => module.openStats(...args))
                .then(() => showSavedAIProfile());
        const closeStats = (...args) => ensureStatsModule().then((module) => module.closeStats(...args));
        const toggleStatsUniqueTable = (...args) => ensureStatsModule().then((module) => module.toggleStatsUniqueTable(...args));
        const changeStatsView = (...args) => {
            void showSavedAIProfile();
            return ensureStatsModule().then((module) => module.changeStatsView(...args));
        };
        const changeStatsPeriod = (...args) => ensureStatsModule().then((module) => module.changeStatsPeriod(...args));
        const calculateStats = (...args) => ensureStatsModule().then((module) => module.calculateStats(...args));
        const updateBeanMeter = (...args) => ensureStatsModule().then((module) => module.updateBeanMeter(...args));
        const renderCharts = (...args) => ensureStatsModule().then((module) => module.renderCharts(...args));

        const setRating = (r) => { const c=document.getElementById('starContainer'); document.getElementById('ratingInput').value=r; for(let i=0;i<c.children.length;i++){ if(i<r)c.children[i].classList.add('active'); else c.children[i].classList.remove('active'); } };

        let importExportModulePromise = null;
        const ensureImportExportModule = async () => {
            if (!importExportModulePromise) {
                importExportModulePromise = (async () => {
                    const { createImportExportModule } = await import('../../features/import-export/import-export.js');
                    return createImportExportModule({
                        refreshBrewArchive,
                        loadBrewsWithGraphs: (...args) => brewGraphs.loadBrewsWithGraphs(...args),
                        getCurrentUser: () => getCurrentUserState(),
                        getPendingImportBrews: () => getPendingImportBrewsState(),
                        setPendingImportBrews: (value) => setPendingImportBrewsState(value),
                        parseBeanconquerorCSV,
                        mapBeanconquerorBrews,
                        dataService,
                        getFilteredCoffees: () => getFilteredCoffees(),
                        getBeans: () => getBeansState(),
                        getCoffeeTypes: () => getCoffeeTypesState(),
                        getGasItems: () => getGasItemsState(),
                        getCoffeeTypeDisplay: (brew) => getCoffeeTypeDisplay(brew),
                        getCoffeeTypeForBrew: (brew) => getCoffeeTypeForBrew(brew),
                        openAppConfirm
                    });
                })();
            }
            return importExportModulePromise;
        };

        const resetImportState = (...args) => ensureImportExportModule().then((module) => module.resetImportState(...args));
        const renderImportPreview = (...args) => ensureImportExportModule().then((module) => module.renderImportPreview(...args));
        const openImportExportModal = (...args) => 
            Promise.all([ensureImportExportMounted(), ensureImportExportModule()])
                .then(([, module]) => module.openImportExportModal(...args));
        const closeImportExportModal = (...args) => ensureImportExportModule().then((module) => module.closeImportExportModal(...args));
        const setImportExportMode = (...args) => ensureImportExportModule().then((module) => module.setImportExportMode(...args));
        const openImportModal = (...args) => ensureImportExportModule().then((module) => module.openImportModal(...args));
        const closeImportModal = (...args) => ensureImportExportModule().then((module) => module.closeImportModal(...args));
        const handleImportFileChange = (...args) => ensureImportExportModule().then((module) => module.handleImportFileChange(...args));
        const performImport = (...args) => ensureImportExportModule().then((module) => module.performImport(...args));
        const openExportModal = (...args) => ensureImportExportModule().then((module) => module.openExportModal(...args));
        const closeExportModal = (...args) => ensureImportExportModule().then((module) => module.closeExportModal(...args));
        const performExport = (...args) => ensureImportExportModule().then((module) => module.performExport(...args));
        const exportBrewsAsCSV = (...args) => ensureImportExportModule().then((module) => module.exportBrewsAsCSV(...args));
        const exportBrewsAsBeanconquerorCSV = (...args) => ensureImportExportModule().then((module) => module.exportBrewsAsBeanconquerorCSV(...args));
        const exportAsJSON = (...args) => ensureImportExportModule().then((module) => module.exportAsJSON(...args));
        const exportCoffeesAsCSV = (...args) => ensureImportExportModule().then((module) => module.exportCoffeesAsCSV(...args));
        const exportCoffeesAsJSON = (...args) => ensureImportExportModule().then((module) => module.exportCoffeesAsJSON(...args));

        const { getCoffeeTypeForBrew, getCoffeeTypeDisplay, getCoffeeTypeForBean, getBeanCoffeeTypeDisplay } =
            createCoffeeDisplayModule({
                getBeans: () => getBeansState(),
                getCoffeeTypes: () => getCoffeeTypesState()
            });

        const { exportCSV, handleRecipeInput } = createBrewCsvRecipeModule({
            getFilteredCoffees,
            getCoffeeTypeDisplay,
            getGasItems: () => getGasItemsState()
        });
        const { openRatioCalcModal, closeRatioCalcModal, handleRatioCalcInput } = createBrewRatioCalcModule();
        let labResultsModulePromise = null;
        const ensureLabResultsModule = async () => {
            if (!labResultsModulePromise) {
                labResultsModulePromise = (async () => {
                    await ensureLabResultsModalMounted();
                    const { createLabResultsModule } = await import('../../features/brews/lab-results.js');
                    return createLabResultsModule({
                        loadBrewsWithGraphs: (...args) => brewGraphs.loadBrewsWithGraphs(...args),
                        getFilteredCoffees,
                        getCoffeeTypeDisplay,
                        getChart,
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'brews.lab-results' })
                    });
                })();
            }
            return labResultsModulePromise;
        };
        const openLabResultsModal = (...args) => ensureLabResultsModule().then((module) => module.openLabResultsModal(...args));
        const closeLabResultsModal = (...args) => ensureLabResultsModule().then((module) => module.closeLabResultsModal(...args));
        const setLabResultCustomGraphRenderMode = (...args) =>
            ensureLabResultsModule().then((module) => module.setLabResultCustomGraphRenderMode(...args));
        const startLabResultBrewLongPress = (...args) =>
            ensureLabResultsModule().then((module) => module.startLabResultBrewLongPress(...args));
        const toggleLabResultGraph = (...args) => ensureLabResultsModule().then((module) => module.toggleLabResultGraph(...args));
        const toggleLabResultXField = (...args) => ensureLabResultsModule().then((module) => module.toggleLabResultXField(...args));
        const toggleLabResultYField = (...args) => ensureLabResultsModule().then((module) => module.toggleLabResultYField(...args));
        const toggleLabResultBrewSelection = (...args) =>
            ensureLabResultsModule().then((module) => module.toggleLabResultBrewSelection(...args));
        initCoffeeDetailsUi();

        const {
            showBeanForBrew,
            showCoffeeForBrew,
            closeCoffeeCardMenu,
            getBeanLabelForBrew,
            populateBrewQuickEditBeanOptions,
            enterBrewQuickEditMode,
            cancelBrewQuickEditMode,
            saveBrewQuickEdits,
            editBrewFromCard,
            updateCoffeeCardActionMenu,
            refreshQuickEditGearFieldVisibility
        } = createBrewsCardActionsModule({
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getCurrentCoffeeCardId: () => getCurrentCoffeeCardIdState(),
            getCurrentCoffeeCard: () => getCurrentCardCoffeeState(),
            getCoffees: () => getCoffeesState(),
            getBeans: () => getBeansState(),
            getGasItems: () => getGasItemsState(),
            getCoffeeTypes: () => getCoffeeTypesState(),
            brewsRepo,
            parseNum,
            handleQuickEditRecipeInput: (...args) => handleQuickEditRecipeInput(...args),
            dispatchCommand: (commandName, payload) =>
                appCommands?.dispatch?.(commandName, payload, { source: 'brews.card-actions' }),
            closeCoffeeCard: (...args) => closeCoffeeCard(...args),
            getBeanCoffeeTypeDisplay: (...args) => getBeanCoffeeTypeDisplay(...args),
            showToast
        });

        const { resetCardPhotoState, triggerCardPhoto, handleCardPhoto } = createBrewsCardPhotoModule();

        const {
            populateCardData,
            getBrewTableOrder,
            openCard: openBrewCardImpl,
            openCardWithOrder: openBrewCardWithOrderImpl,
            updateCoffeeCardNav,
            navigateCoffeeCard,
            closeCoffeeCard
        } = createBrewsCardUiModule({
            getCurrentView: () => getCurrentViewState(),
            getCoffees: () => getCoffeesState(),
            getBeans: () => getBeansState(),
            getGasItems: () => getGasItemsState(),
            getBrewTableOrderIds: () =>
                selectVisibleBrewOrderIds({
                    filteredSortedBrews: getFilteredCoffees(),
                    displayedCount: getDisplayedBrewsCountState()
                }),
            getCoffeeTypeForBrew: (...args) => getCoffeeTypeForBrew(...args),
            getCoffeeTypeDisplay: (...args) => getCoffeeTypeDisplay(...args),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            getStarDisplay,
            formatTime,
            getTempBadge: (...args) => getTempBadge(...args),
            setCurrentCardCoffee: (value) => setCurrentCardCoffeeState(value),
            getCurrentCoffeeCardId: () => getCurrentCoffeeCardIdState(),
            setCurrentCoffeeCardId: (value) => setCurrentCoffeeCardIdState(value),
            setCurrentCardGraphData: (value) => setCurrentCardGraphDataState(value),
            updateCoffeeCardActionMenu: (...args) => updateCoffeeCardActionMenu(...args),
            dispatchCommand: (commandName, payload) =>
                appCommands?.dispatch?.(commandName, payload, { source: 'brews.card-ui' }),
            cancelBrewQuickEditMode: (...args) => cancelBrewQuickEditMode(...args),
            resetCardPhotoState: (...args) => resetCardPhotoState(...args),
            openLightbox: (...args) => openLightbox?.(...args),
            getBrewCardRecipe: () => ({
                html: (brew) => recipesFeature.brewCardRecipeHtml(brew),
                open: (recipeId, ownerUid) => recipesFeature.openRecipeFromBrewCard(recipeId, ownerUid)
            })
        });

        let brewsCardGraphModulePromise = null;
        const ensureBrewsCardGraphModule = async () => {
            if (!brewsCardGraphModulePromise) {
                brewsCardGraphModulePromise = (async () => {
                    const { createBrewsCardGraphModule } = await import('../../features/brews/brews-card-graph.js');
                    return createBrewsCardGraphModule({
                        getCurrentCardGraphData: () => getCurrentCardGraphDataState(),
                        setCurrentCardGraphData: (value) => setCurrentCardGraphDataState(value),
                        loadBrewWithGraph: (...args) => brewGraphs.loadBrewWithGraph(...args),
                        getCurrentCardCoffee: () => getCurrentCardCoffeeState(),
                        getCurrentCoffeeCardId: () => getCurrentCoffeeCardIdState(),
                        getBrewTableOrder: (...args) => getBrewTableOrder(...args),
                        getCoffeeTypeDisplay: (...args) => getCoffeeTypeDisplay(...args),
                        dispatchCommand: (commandName, payload) =>
                            appCommands?.dispatch?.(commandName, payload, { source: 'brews.card-graph' }),
                        ensureGraphModalsMounted: (...args) => ensureGraphModalsMounted(...args)
                    });
                })().catch((error) => {
                    brewsCardGraphModulePromise = null;
                    throw error;
                });
            }
            return brewsCardGraphModulePromise;
        };
        const openCardGraphModal = (...args) =>
            ensureBrewsCardGraphModule().then((module) => module.openCardGraphModal(...args));
        const closeCardGraphModal = (...args) => {
            const modal = document.getElementById('cardGraphModal');
            if (modal) modal.classList.add('hidden');
            if (!brewsCardGraphModulePromise) return;
            void brewsCardGraphModulePromise
                .then((module) => module.closeCardGraphModal(...args))
                .catch((error) => console.error('Failed closing card graph modal:', error));
        };
        const updateCoffeeGraphNav = (...args) =>
            ensureBrewsCardGraphModule().then((module) => module.updateCoffeeGraphNav(...args));
        const navigateCoffeeCardFromGraph = (...args) =>
            ensureBrewsCardGraphModule().then((module) => module.navigateCoffeeCardFromGraph(...args));

        console.log('[AppComposition] calling createScalesController, appCommands:', !!appCommands, 'registerCommand:', !!appCommands?.registerCommand);
        createScalesController({
            appCommands,
            ensureScalesFeature: (...args) => ensureScalesFeature(...args),
            getCoffeeScale: () => {
                const val = scalesFeature?.coffeeScale ?? coffeeScale;
                console.log('[getCoffeeScale] scalesFeature?.coffeeScale:', scalesFeature?.coffeeScale, 'coffeeScale:', coffeeScale, 'returning:', val);
                return val;
            }
        });
        console.log('[AppComposition] createScalesController done');

        const {
            populateForm,
            refreshBrewGearField,
            setBrewGearScope,
            getSelectedBrewGearIds,
            setSelectedBrewGearIds,
            handleFormSubmit,
            discardForm,
            editCoffee,
            fastDuplicateFromCard,
            fastRepeatCoffee,
            duplicateFromCard,
            duplicateCoffee,
            cloneBrew,
            deleteCoffee,
            resetFormState
        } = createBrewsCoordinator({
            formDeps: {
                setRating,
                setNotesMode,
                getCoffeeScale: () => coffeeScale,
                getBrewRecipeField: () => recipesFeature.brewRecipeField,
                getGasItems: () => getGasItemsState(),
                fillBeanDetails
            },
            actionsDeps: {
                loadBrewWithGraph: (...args) => brewGraphs.loadBrewWithGraph(...args),
                getCurrentUser: () => getCurrentUserState(),
                getCurrentView: () => getCurrentViewState(),
                getCurrentCoffeeCardId: () => getCurrentCoffeeCardIdState(),
                getCurrentCardCoffee: () => getCurrentCardCoffeeState(),
                getCoffees: () => getCoffeesState(),
                getBeans: () => getBeansState(),
                getCoffeeTypes: () => getCoffeeTypesState(),
                getGasItems: () => getGasItemsState(),
                getBeanCoffeeTypeDisplay,
                brewsRepo,
                brewDrafts,
                openAppConfirm,
                parseNum,
                setNotesMode,
                resetSca,
                setRating,
                toggleForm,
                updateBeanDropdown,
                setCoffeeDetailsCollapsed,
                closeCoffeeCard,
                closeCoffeeCardMenu,
                handleQuickEditRecipeInput,
                dispatchCommand: (commandName, payload) =>
                    appCommands?.dispatch?.(commandName, payload, { source: 'brews.actions' }),
                uploadPendingCoffeeTypeImage,
                takePendingAIBagPrice,
                clearPendingAIBeanImageFile,
                getCoffeeScale: () => coffeeScale,
                showToast,
                getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
                openBrewFormModal: dispatchBrewOpenForm,
                showBrewGraph: () => showBrewGraph(),
                ensureBrewsFormModalMounted: () => ensureBrewsFormModalMounted(),
                addBeanToLocalState: (bean) => setBeansState([...getBeansState(), bean]),
                getBrewRecipeField: () => recipesFeature.brewRecipeField
            },
            refreshQuickEditGearFieldVisibility,
            setRefreshBrewGearSelectors: (fn) => { refreshBrewGearSelectors = fn; }
        });

        const { renderPinnedTiles } = createPinCoordinator({
            dataService,
            appCommands,
            appEvents,
            autoPinOpenBagsIfEnabled,
            autoUnpinClosedBagsIfEnabled,
            getCurrentUser: () => getCurrentUserState(),
            getCurrentView: () => getCurrentViewState(),
            getCurrentSort: () => getCurrentSortState(),
            getActiveFilters: () => getActiveFiltersState(),
            getCoffees: () => getCoffeesState(),
            setCoffees: (value) => setCoffeesState(value),
            getBeans: () => getBeansState(),
            getPinnedBrewsPreferences: () => getPinnedBrewsPreferencesState(),
            getBeanCalculatedStock,
            getCoffeeTypeForBrew,
            getCoffeeTypeDisplay
        });

        const { toggleActionMenu } = createActionMenuModule();

        const hideAiProfile = () => {
            document.getElementById('aiProfileContainer')?.classList.add('hidden');
        };

        const hideGalleryModal = () => {
            document.getElementById('galleryModal')?.classList.add('hidden');
        };

        const hidePreferencesModal = () => {
            document.getElementById('preferencesModal')?.classList.add('hidden');
        };

        const handleCoffeeCardOverlayClick = (event) => {
            event.stopPropagation();
            if (!event.target.closest('.action-menu') && !event.target.closest('.action-menu-toggle')) {
                closeCoffeeCardMenu();
            }
        };

        const handleBeanCardOverlayClick = (event) => {
            event.stopPropagation();
            if (!event.target.closest('.action-menu') && !event.target.closest('.action-menu-toggle')) {
                closeBeanCardMenu();
            }
        };

        const handleCoffeeTypeCardOverlayClick = (event) => {
            event.stopPropagation();
            if (!event.target.closest('.action-menu') && !event.target.closest('.action-menu-toggle')) {
                closeCoffeeTypeCardMenu();
            }
        };

        const handleGasCardOverlayClick = (event) => {
            event.stopPropagation();
            if (!event.target.closest('.action-menu') && !event.target.closest('.action-menu-toggle')) {
                closeGasCardMenu();
            }
        };
        // Initialize animation preference
        const initAnimationPreference = () => {
            applyAnimationPreference();
        };
        initAnimationPreference();

        let hasBoundServiceWorkerRouteMessages = false;
        const bindServiceWorkerRouteMessages = () => {
            if (hasBoundServiceWorkerRouteMessages) return;
            if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
            hasBoundServiceWorkerRouteMessages = true;
            navigator.serviceWorker.addEventListener('message', (event) => {
                const payload = event?.data && typeof event.data === 'object' ? event.data : null;
                if (!payload) return;
                const targetRoute = typeof payload.route === 'string' ? payload.route.trim() : '';
                if (targetRoute !== '/moments' && targetRoute !== 'moments') return;
                try {
                    openGallery?.();
                } catch (error) {
                    console.error('Failed opening moments from service worker message:', error);
                }
            });
        };
        bindServiceWorkerRouteMessages();

        installCardNavigationHandlers({
            navigateBeanCard,
            navigateCoffeeCard,
            navigateCoffeeCardFromGraph,
            navigateCoffeeTypeCard,
            navigateGasCard,
            showPrevLightboxImage,
            showNextLightboxImage,
            handleEscapeKey
        });

        const authStateChangedHandler = createAuthStateChangedHandler({
            initUserData,
            applyLocalHomeSnapshot,
            initPushNotifications: async () => pushNotifications.handlePreferencesChanged(null, { trigger: 'auth-init' }),
            loadFollowingList,
            changeView,
            initNotificationListener,
            openHelp,
            openGallery,
            initLightboxListeners,
            clearPushNotifications: async () => pushNotifications.cleanupOnLogout(),
            clearNotificationSubscription,
            clearViewSubscriptions
        });
        const { handleAuthStateChanged, bindGlobalSearchInput } = createAppLifecycleModule({
            setCurrentUser: (value) => setCurrentUserState(value),
            authStateChangedHandler,
            setDisplayedBrewsCount: (value) => setDisplayedBrewsCountState(value),
            renderTable: (...args) => renderTable(...args),
            brewsPerPage: BREWS_PER_PAGE
        });

        const sendEmailLinkActivation = () => {
            if (typeof emailLinkAuth.sendEmailLinkActivation === 'function') {
                return emailLinkAuth.sendEmailLinkActivation();
            }
        };

        const sendEmailLinkLogin = () => {
            if (typeof emailLinkAuth.sendEmailLinkLogin === 'function') {
                return emailLinkAuth.sendEmailLinkLogin();
            }
        };

        const openCoffeeCardQuickEdit = (brewId, event) => {
            appCommands?.dispatch?.(
                'brews.openCard',
                { id: brewId, event: event || null, options: {} },
                { source: 'container.openCoffeeCardQuickEdit' }
            );
            setTimeout(() => enterBrewQuickEditMode(), 0);
        };
        const brewsOpenCard = (brewId, event = null) => {
            appCommands?.dispatch?.(
                'brews.openCard',
                { id: brewId, event, options: {} },
                { source: 'container.brewsOpenCard' }
            );
        };
        const openBrewCardGraph = (brewId, event = null) => {
            if (event) event.stopPropagation();
            appCommands?.dispatch?.(
                'brews.openCard',
                { id: brewId, event: null, options: {} },
                { source: 'container.openBrewCardGraph' }
            );
            let attempts = 0;
            const tryOpenGraph = () => {
                attempts += 1;
                const isTargetCard = getCurrentCoffeeCardIdState() === brewId;
                const hasGraphData = !!getCurrentCardGraphDataState();
                if ((isTargetCard && hasGraphData) || attempts >= 3) {
                    openCardGraphModal(null, true);
                    return;
                }
                requestAnimationFrame(tryOpenGraph);
            };
            requestAnimationFrame(tryOpenGraph);
        };
        const beansOpenCard = (beanId, event = null) => {
            appCommands?.dispatch?.(
                'beans.openCard',
                { beanId, event, keepNavigationOrder: false },
                { source: 'container.beansOpenCard' }
            );
        };
        const beansOpenCardForEdit = (beanId, event = null) => {
            appCommands?.dispatch?.(
                'beans.openCardForEdit',
                { beanId, event },
                { source: 'container.beansOpenCardForEdit' }
            );
        };

        const openExternalUrl = (url) => {
            if (!url) return;
            openWebUrl(url);
        };

        const {
            openBrewFormModal: openBrewFormModalImpl,
            closeBrewFormModal,
            discardBrewFormModal,
            submitBrewFormModal
        } = createBrewsFormModalModule({
            getCurrentView: () => getCurrentViewState(),
            changeView,
            resetFormState,
            toggleForm,
            openAppConfirm
        });
        const openBrewFormModal = (...args) =>
            // Mount the form HTML first so initCoffeeScale can bind brewWeighBtn/brewTimerBtn/brewResetScaleBtn
            ensureBrewsFormModalMounted()
                .then(() => ensureScalesMounted())
                .then(() => ensureScalesFeature())
                .then(() => {
                    // Re-bind brew form buttons and graph controls in case scales was initialised before the form was mounted
                    coffeeScale?.bindBrewFormControls?.();
                    coffeeScale?.bindGraphControls?.();
                })
                .then(() => openBrewFormModalImpl(...args));

        const openAddBrewFromPinned = createOpenAddBrewFromPinned({
            openBrewFormModal
        });

        // The add button (header on desktop, floating on mobile) adds what the visible
        // page is about; pages without anything to add (statistics) and brews add a brew.
        const openAddForCurrentPage = (event = null) => {
            const visiblePage = document.querySelector('[data-app-page]:not(.hidden)');
            const pageKey = visiblePage?.getAttribute('data-app-page') || '';
            if (pageKey === 'beans') return createBeanFromModal();
            if (pageKey === 'coffees') return createCoffeeTypeFromModal();
            if (pageKey === 'gear') return createGasItemFromModal();
            if (pageKey === 'recipes') return createRecipeFromModal();
            return openAddBrewFromPinned(event);
        };

        registerBrewsFilterCommands({
            appCommands,
            clearSearch,
            clearAllFilters,
            applyFilter,
            renderTable,
            renderActiveFilters,
            getBrewsPerPage: () => BREWS_PER_PAGE,
            setDisplayedBrewsCount: (value) => setDisplayedBrewsCountState(value)
        });
        createBrewsController({
            appCommands,
            openCard: async (id, event = null, options = {}) => {
                await ensureBrewsCardMounted();
                openBrewCardImpl(id, event, options);
            },
            openCardWithOrder: async (id, order = [], event = null, options = {}) => {
                await ensureBrewsCardMounted();
                openBrewCardWithOrderImpl(id, order, event, options);
            },
            openForm: (event = null, options = {}) => openBrewFormModal(event, options),
            showForCoffeeType: (coffeeTypeId) => {
                if (!coffeeTypeId) return;
                clearSearch();
                clearAllFilters();
                const nextFilters = { ...(getActiveFiltersState() || {}), coffeeType: coffeeTypeId };
                setActiveFiltersState(nextFilters);
                setDisplayedBrewsCountState(BREWS_PER_PAGE);
                renderTable();
                renderActiveFilters();
                document.getElementById('brewsTableMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            },
            showForBean: (beanId) => {
                if (!beanId) return;
                clearSearch();
                clearAllFilters();
                const nextFilters = { ...(getActiveFiltersState() || {}), bean: beanId };
                setActiveFiltersState(nextFilters);
                setDisplayedBrewsCountState(BREWS_PER_PAGE);
                renderTable();
                renderActiveFilters();
                document.getElementById('brewsTableMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            },
            openFormForBean: (beanId, event = null) => {
                if (!beanId) return;
                if (getCurrentViewState() !== 'mine') changeView('mine');
                // All DOM work must happen after the form HTML is mounted (lazy).
                // Pass reset:false and fill bean details inside the .then so they
                // run on the already-mounted form, keeping initialSnapshot accurate.
                openBrewFormModal(event, {
                    reset: false,
                    syncTitleFromForm: true,
                    onBeforeShow: () => {
                        const select = document.getElementById('savedBeanSelect');
                        if (select) select.value = beanId;
                        fillBeanDetails(beanId);
                        toggleForm(true);
                    }
                });
            },
            refreshTable: () => {
                renderTable();
                renderActiveFilters();
            }
        });

        const { actions, featureActions } = createActionAssemblies({
            addScaToNotes,
            openRecipes,
            closeRecipes,
            createRecipeFromModal,
            acceptFriendRequest,
            applyBeansFilterFromQuick,
            applyCoffeeTypesFilterFromQuick,
            applyFilter,
            applyFilterFromQuick,
            applyGasFilterFromQuick,
            beansOpenCard,
            beansOpenCardForEdit,
            brewsOpenCard,
            openBrewCardGraph,
            bulkAddGearToBrews,
            cancelBeanEditMode,
            cancelBrewQuickEditMode,
            cancelCoffeeTypeEditMode,
            cancelGasEditMode,
            changeStatsPeriod,
            changeStatsView,
            changeView,
            clearAllFilters,
            clearBeansFilters,
            clearBeansSearch,
            clearCoffeeTypesFilters,
            clearCoffeeTypesSearch,
            clearGasFilters,
            clearGasSearch,
            clearSearch,
            cloneBrew,
            closeAbout,
            closeAppConfirm,
            closeAutoArchiveToast,
            closeAutoPinToast,
            closeStickyToast,
            closeBeanCard,
            closeBeanCardMenu,
            closeBeanCreatedToast,
            closeBeans,
            closeBrewFormModal,
            closeCardGraphModal,
            closeCoffeeCard,
            closeCoffeeCardMenu,
            closeCoffeeScaleModal,
            closeCoffeeTypeCard,
            closeCoffeeTypeCardMenu,
            closeCoffeeTypeCreatedToast,
            closeCoffeeTypes,
            closeConnectScaleModal,
            closeConnectDevicesModal,
            closeDeviceTroubleshootModal,
            closeBrewsTableStateMenu,
            closeEasterEgg,
            closeExportModal,
            closeGasBulkAddModal,
            closeGasCard,
            closeGasList,
            closeGasMergeModal,
            closeHelp,
            closeImportExportModal,
            closeImportModal,
            closeLabResultsModal,
            closeMenus,
            closeModal,
            closeStats,
            closeUploadModal,
            copyShareId,
            createBeanFromModal,
            createCoffeeTypeFromModal,
            cloneCoffeeTypeToMine,
            createGasItemFromModal,
            declineFriendRequest,
            deleteBean,
            deleteBrewsTableStatePreset,
            deleteCoffee,
            deleteCoffeeType,
            deleteCoffeeTypeFromTable,
            deleteGasFromTable,
            deleteGasItem,
            deletePhoto,
            discardBrewFormModal,
            discardForm,
            duplicateCoffee,
            duplicateFromCard,
            editBrewFromCard,
            editCoffee,
            enterBeanEditMode,
            enterBrewQuickEditMode,
            enterCoffeeTypeEditMode,
            enterGasEditMode,
            exportBrewsAsBeanconquerorCSV,
            exportBrewsAsCSV,
            exportCSV,
            exportCoffeesAsCSV,
            exportCoffeesAsJSON,
            fastDuplicateFromCard,
            fastRepeatCoffee,
            fillBeanDetails,
            followUser,
            gasToggleActionMenu: toggleActionMenu,
            getFilteredCoffees,
            googleLogin,
            googleLogout,
            handleAIFile,
            handleAutoArchiveToastAction,
            handleBeanCardOverlayClick,
            handleBeanCreatedToastAction,
            handleBeanPhoto,
            handleBeansAIFile,
            handleCardPhoto,
            handleCoffeeCardOverlayClick,
            handleCoffeeTypeCardOverlayClick,
            handleCoffeeTypePhoto,
            handleCoffeeTypesAIFile,
            handleFormSubmit,
            handleGasCardOverlayClick,
            handleGasPhoto,
            handleImportFileChange,
            handlePhotoSubmit,
            handleQuickEditRecipeInput,
            handleRecipeInput,
            handleRatioCalcInput,
            openRatioCalcModal,
            closeRatioCalcModal,
            hideAiProfile,
            hideBrewsTablePrefsModal,
            hideGalleryModal,
            hidePreferencesModal,
            loadMoreBrews,
            loadBrewsTableStatePreset,
            loadMoreGallery,
            mergeGasItem,
            navigateBeanCard,
            navigateCoffeeCard,
            navigateCoffeeCardFromGraph,
            navigateCoffeeTypeCard,
            navigateGasCard,
            openAbout,
            openAddBrewFromPinned,
            openAddForCurrentPage,
            openBeanPhoto,
            openBeans,
            openBeansQuickFilterValues,
            openBrewWithBean,
            openBrewsTablePrefs,
            openCardGraphModal,
            openCoffeeCardQuickEdit,
            openCoffeeFromBeanEdit,
            openCoffeeScaleModal,
            connectDevice,
            openConnectDevicesModal,
            openDeviceTroubleshootModal,
            openCoffeeTypeCard,
            openCoffeeTypeFromTableEdit,
            openCoffeeTypePhoto,
            openCoffeeTypeShopUrl,
            openCoffeeTypes,
            openCoffeeTypesQuickFilterValues,
            openConnectScaleModal,
            openEasterEgg,
            openExportModal,
            openExternalUrl,
            openFilterMenu,
            openFriendsModal,
            openGallery,
            openGasBulkAddFromTable,
            openGasBulkAddModal,
            openGasCard,
            openGasFromTableEdit,
            openGasList,
            openGasMergeFromTable,
            openGasMergeModal,
            openGasPhoto,
            openGasQuickFilterValues,
            openHelp,
            openScaWheelLightbox,
            openImportExportModal,
            openImportModal,
            openLabResultsModal,
            openNewBag,
            openNewBagForCoffeeType,
            openNewBagForCoffeeTypeFromTable,
            openPreferences,
            openQuickFilterValues,
            openSelectedBeanForEdit,
            openStats,
            openUploadModal,
            performExport,
            performImport,
            pinToggleActionMenu: toggleActionMenu,
            refreshFriendRequests,
            refreshTableData,
            removeBlockedUser,
            removeFollower,
            removeBeanPhoto,
            replaceCoffeeTypePhotoWithBackgroundRemoved,
            removeCoffeeTypePhoto,
            removeGasPhoto,
            resetCardPhotoState,
            resetDeviceTimer,
            resetFormState,
            resetSca,
            resetLightboxZoom,
            resolveAppConfirm,
            saveBeanCardEdits,
            saveBeanFrozenDate,
            saveBeanOpenedDate,
            saveBeanPrice,
            saveBeanRoastDate,
            saveBeanStock,
            saveBrewQuickEdits,
            saveCurrentBrewsTableState,
            saveCoffeeTypeEdits,
            saveGasEdits,
            searchPublicUsers,
            sendEmailLinkActivation,
            sendEmailLinkLogin,
            sendFriendRequest,
            setBeansSearch,
            setBeansSort,
            setCoffeeTypesSearch,
            setCoffeeTypesSort,
            setGasSearch,
            setGasSort,
            setImportExportMode,
            setLabResultCustomGraphRenderMode,
            setNotesMode,
            setRating,
            stepTemp,
            startLabResultBrewLongPress,
            showBeanForBrew,
            showBeansForCoffeeType,
            showBeansForCoffeeTypeFromTable,
            showBrewsForBean,
            showBrewsForCoffeeType,
            showBrewsForCoffeeTypeFromTable,
            showBrewsForGear,
            showCoffeeForBean,
            showCoffeeForBrew,
            sortBy,
            submitBrewFormModal,
            switchDeviceTab,
            switchGalleryTab,
            switchModalTab,
            tareDevice,
            toggleSocialAccordion,
            toggleActionMenu,
            toggleAiMenu,
            toggleAllFriends,
            toggleBeanArchive,
            toggleBeanFrozen,
            toggleBeansAiMenu,
            toggleBeansQuickFilter,
            toggleCoffeeDetails,
            toggleExtractionSection,
            toggleCoffeeTypesAiMenu,
            toggleCoffeeTypesQuickFilter,
            toggleDrinkOther,
            toggleDeviceTimer,
            toggleForm,
            toggleGasArchive,
            toggleGasArchiveFromTable,
            toggleGasQuickFilter,
            toggleBrewsTableStateMenu,
            toggleLabResultBrewSelection,
            toggleLabResultGraph,
            toggleLabResultXField,
            toggleLabResultYField,
            toggleMainMenu,
            toggleMethodOther,
            togglePublicProfile,
            toggleQuickFilter,
            toggleStatsUniqueTable,
            triggerAIScan,
            triggerAIUrl,
            triggerAIProfile,
            triggerBeanPhoto,
            triggerBeansAIScan,
            triggerBeansAIUrl,
            triggerCardPhoto,
            triggerCoffeeTypePhoto,
            triggerCoffeeTypesAIScan,
            triggerCoffeeTypesAIUrl,
            triggerGasPhoto,
            unfollowUser,
            updateBeanMeter
        });

        const initializeHistoryRoutes = () => {
            if (typeof window === 'undefined' || !window.history || typeof window.history.pushState !== 'function') return;

            const APP_BASE_PATH = '/Coffee-Dial';
            const ROUTE_KEYS = [
                'moments',
                'beans',
                'gear',
                'recipes',
                'coffees',
                'statistics',
                'preferences',
                'import-export',
                'help',
                'about',
                'lab-results',
                'profile',
                'brew'
            ];
            const ROUTE_KEY_SET = new Set(ROUTE_KEYS);
            const shouldUseBasePath = () => {
                const pathname = window.location.pathname || '/';
                return pathname.startsWith(`${APP_BASE_PATH}/`) || pathname === APP_BASE_PATH || (window.location.hostname || '').endsWith('github.io');
            };
            const getBasePath = () => (shouldUseBasePath() ? APP_BASE_PATH : '');
            const stripBasePath = (fullPath = '/') => {
                const base = getBasePath();
                if (!base) return fullPath || '/';
                if (fullPath === base) return '/';
                if (fullPath.startsWith(`${base}/`)) return fullPath.slice(base.length) || '/';
                return fullPath || '/';
            };
            const buildFullPath = () => {
                const base = getBasePath();
                if (!base) return '/';
                return `${base}/`;
            };

            const encodeRouteSearch = (routeKeys = [], preserveSearch = window.location.search || '') => {
                const params = new URLSearchParams(preserveSearch);
                ROUTE_KEYS.forEach((key) => params.delete(key));
                const parts = [];
                params.forEach((value, key) => {
                    if (value === '') parts.push(encodeURIComponent(key));
                    else parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
                });
                routeKeys.forEach((key) => {
                    if (!ROUTE_KEY_SET.has(key)) return;
                    parts.push(encodeURIComponent(key));
                });
                return parts.length ? `?${parts.join('&')}` : '';
            };

            const normalizeRouteKey = (value) => {
                const key = typeof value === 'string' ? value.trim() : '';
                return ROUTE_KEY_SET.has(key) ? key : '';
            };

            const PAGE_ROUTE_KEY_SET = new Set(PAGE_ROUTE_KEYS);
            const normalizeRouteKeys = (values = []) => {
                const seen = new Set();
                const keys = values
                    .map((value) => normalizeRouteKey(value))
                    .filter((value) => {
                        if (!value || seen.has(value)) return false;
                        seen.add(value);
                        return true;
                    });
                // Pages replace each other: keep only the last page key.
                const lastPageKey = [...keys].reverse().find((key) => PAGE_ROUTE_KEY_SET.has(key));
                return keys.filter((key) => !PAGE_ROUTE_KEY_SET.has(key) || key === lastPageKey);
            };

            const getRouteKeysFromSearch = (search = window.location.search || '') => {
                const params = new URLSearchParams(search);
                const keys = [];
                ROUTE_KEYS.forEach((key) => {
                    if (params.has(key)) keys.push(key);
                });
                return normalizeRouteKeys(keys);
            };

            const getActiveRouteKeysFromLocation = () => {
                const keysFromSearch = getRouteKeysFromSearch(window.location.search || '');
                return keysFromSearch;
            };

            const routeKeysToStateKey = (routeKeys = []) => {
                const normalized = normalizeRouteKeys(routeKeys).sort();
                return normalized.join('|');
            };

            const buildRouteUrl = (routeKeys = [], preserveSearch = window.location.search || '') => {
                const fullPath = buildFullPath();
                const search = encodeRouteSearch(routeKeys, preserveSearch);
                return `${fullPath}${search}`;
            };

            const trackVirtualPageView = (routeKeys = []) => {
                if (typeof window.gtag !== 'function') return;
                const normalizedKeys = normalizeRouteKeys(routeKeys);
                const fullPath = buildFullPath();
                const search = encodeRouteSearch(normalizedKeys, window.location.search || '');
                const location = `${window.location.origin}${fullPath}${search}`;
                window.gtag('event', 'page_view', {
                    page_path: `${fullPath}${search}`,
                    page_location: location,
                    page_title: document.title
                });
            };

            let isApplyingRoute = false;
            // Pages and overlays like preferences and lab results open asynchronously (lazy
            // modules). Until they show, their route key stays in the URL.
            let pendingPageKey = '';
            let pendingPageTimer = null;
            const pendingOpenTimers = new Map();
            const clearPendingOpen = (routeKey) => {
                clearTimeout(pendingOpenTimers.get(routeKey));
                pendingOpenTimers.delete(routeKey);
            };
            const markPendingPage = (routeKey) => {
                if (!ROUTE_KEY_SET.has(routeKey)) return;
                clearPendingOpen(routeKey);
                pendingOpenTimers.set(routeKey, setTimeout(() => pendingOpenTimers.delete(routeKey), 5000));
                if (!PAGE_ROUTE_KEY_SET.has(routeKey)) return;
                pendingPageKey = routeKey;
                if (pendingPageTimer) clearTimeout(pendingPageTimer);
                pendingPageTimer = setTimeout(() => { pendingPageKey = ''; }, 5000);
            };

            const setRoute = (routeKeys, { replace = false } = {}) => {
                const normalized = normalizeRouteKeys(routeKeys);
                const current = getActiveRouteKeysFromLocation();
                if (routeKeysToStateKey(current) === routeKeysToStateKey(normalized)) return;
                const fullPath = buildRouteUrl(normalized, window.location.search || '');
                const { appCard: _leftCard, ...currentState } = window.history.state || {};
                const state = { ...(replace ? (window.history.state || {}) : currentState), appRouteKeys: normalized };
                if (replace) window.history.replaceState(state, document.title, fullPath);
                else window.history.pushState(state, document.title, fullPath);
                trackVirtualPageView(normalized);
            };

            const wrapActionWithRoute = (obj, actionName, routeKey) => {
                const original = obj?.[actionName];
                if (typeof original !== 'function') return;
                obj[actionName] = (...args) => {
                    markPendingPage(routeKey);
                    const result = original(...args);
                    if (!isApplyingRoute) {
                        const current = getActiveRouteKeysFromLocation();
                        const base = PAGE_ROUTE_KEY_SET.has(routeKey)
                            ? current.filter((key) => !PAGE_ROUTE_KEY_SET.has(key))
                            : current;
                        const next = normalizeRouteKeys([...base, routeKey]);
                        setRoute(next);
                    }
                    return result;
                };
            };

            const removeRouteKeyFromLocation = (routeKey) => {
                const key = normalizeRouteKey(routeKey);
                if (!key) return;
                const current = getActiveRouteKeysFromLocation();
                if (!current.includes(key)) return;
                setRoute(current.filter((entry) => entry !== key));
            };

            const wrapCloseRouteKey = (obj, actionName, routeKey) => {
                const original = obj?.[actionName];
                if (typeof original !== 'function') return;
                obj[actionName] = (...args) => {
                    const result = original(...args);
                    if (!isApplyingRoute) removeRouteKeyFromLocation(routeKey);
                    return result;
                };
            };

            const closeRoutedViews = () => {
                const closeFns = [
                    actions.closeStats,
                    actions.closeBeans,
                    actions.closeGasList,
                    actions.closeCoffeeTypes,
                    actions.hideGalleryModal,
                    actions.hidePreferencesModal,
                    actions.closeImportExportModal,
                    actions.closeHelp,
                    actions.closeAbout,
                    actions.closeLabResultsModal,
                    actions.closeBrewFormModal,
                    actions.closeModal
                ];
                closeFns.forEach((fn) => {
                    if (typeof fn !== 'function') return;
                    try {
                        fn();
                    } catch (_) {
                        // Ignore close errors while syncing route state.
                    }
                });
            };

            const authRequiredRouteKeys = new Set(['beans', 'coffees', 'recipes', 'statistics', 'import-export', 'profile', 'brew']);
            const isAuthDeferredRouteKey = (routeKey) => {
                const key = normalizeRouteKey(routeKey);
                if (!key) return false;
                return authRequiredRouteKeys.has(key) && !getCurrentUserState?.();
            };

            const openRouteKey = (routeKey) => {
                const key = normalizeRouteKey(routeKey);
                if (!key) return;
                if (isAuthDeferredRouteKey(key)) return;
                markPendingPage(key);
                if (key === 'moments') return actions.openGallery?.();
                if (key === 'beans') return actions.openBeans?.();
                if (key === 'gear') return actions.openGasList?.();
                if (key === 'recipes') return actions.openRecipes?.();
                if (key === 'coffees') return actions.openCoffeeTypes?.();
                if (key === 'statistics') return actions.openStats?.();
                if (key === 'preferences') return actions.openPreferences?.();
                if (key === 'import-export') return actions.openImportExportModal?.('export');
                if (key === 'help') return actions.openHelp?.();
                if (key === 'about') return actions.openAbout?.();
                if (key === 'lab-results') return actions.openLabResultsModal?.();
                if (key === 'profile') return actions.openFriendsModal?.();
                if (key === 'brew') return actions.openAddBrewFromPinned?.(null);
            };

            const routeModalIdByKey = new Map([
                ['moments', 'galleryModal'],
                ['beans', 'beansPage'],
                ['gear', 'gasPage'],
                ['recipes', 'recipesPage'],
                ['coffees', 'coffeeTypesPage'],
                ['statistics', 'statsPage'],
                ['preferences', 'preferencesModal'],
                ['import-export', 'importExportModal'],
                ['help', 'helpModal'],
                ['about', 'aboutModal'],
                ['lab-results', 'labResultsModal'],
                ['profile', 'modalOverlay'],
                ['brew', 'brewFormModal']
            ]);

            const isModalVisible = (modalId) => {
                const el = document.getElementById(modalId);
                return !!el && !el.classList.contains('hidden');
            };

            const syncRouteFromModalVisibility = () => {
                if (isApplyingRoute) return;
                const current = getActiveRouteKeysFromLocation();
                if (!current.length) return;
                const visible = current.filter((key) => {
                    if (isAuthDeferredRouteKey(key)) return true;
                    if (PAGE_ROUTE_KEY_SET.has(key)) return true;
                    const modalId = routeModalIdByKey.get(key);
                    if (!modalId) return false;
                    if (isModalVisible(modalId)) {
                        clearPendingOpen(key);
                        return true;
                    }
                    return pendingOpenTimers.has(key);
                });
                if (routeKeysToStateKey(current) !== routeKeysToStateKey(visible)) {
                    setRoute(visible);
                }
            };

            const applyRoute = (routeKeys, { track = true } = {}) => {
                const normalized = normalizeRouteKeys(routeKeys);
                isApplyingRoute = true;
                try {
                    closeRoutedViews();
                    normalized.forEach((key) => {
                        openRouteKey(key);
                    });
                } finally {
                    isApplyingRoute = false;
                }
                const current = getActiveRouteKeysFromLocation();
                if (routeKeysToStateKey(current) !== routeKeysToStateKey(normalized)) {
                    const state = { ...(window.history.state || {}), appRouteKeys: normalized };
                    window.history.replaceState(state, document.title, buildRouteUrl(normalized, window.location.search || ''));
                }
                if (track) trackVirtualPageView(normalized);
            };

            [
                ['openGallery', 'moments'],
                ['openBeans', 'beans'],
                ['openGasList', 'gear'],
                ['openRecipes', 'recipes'],
                ['openCoffeeTypes', 'coffees'],
                ['openStats', 'statistics'],
                ['openPreferences', 'preferences'],
                ['openImportExportModal', 'import-export'],
                ['openHelp', 'help'],
                ['openAbout', 'about'],
                ['openLabResultsModal', 'lab-results'],
                ['openFriendsModal', 'profile'],
                ['openAddBrewFromPinned', 'brew']
            ].forEach(([actionName, routeKey]) => {
                wrapActionWithRoute(actions, actionName, routeKey);
                wrapActionWithRoute(featureActions, actionName, routeKey);
            });

            [
                ['hideGalleryModal', 'moments'],
                ['hidePreferencesModal', 'preferences'],
                ['closeImportExportModal', 'import-export'],
                ['closeHelp', 'help'],
                ['closeAbout', 'about'],
                ['closeLabResultsModal', 'lab-results'],
                ['closeStats', 'statistics'],
                ['closeBeans', 'beans'],
                ['closeGasList', 'gear'],
                ['closeRecipes', 'recipes'],
                ['closeCoffeeTypes', 'coffees'],
                ['closeBrewFormModal', 'brew']
            ].forEach(([actionName, routeKey]) => {
                wrapCloseRouteKey(actions, actionName, routeKey);
                wrapCloseRouteKey(featureActions, actionName, routeKey);
            });

            const closeModalOriginal = actions.closeModal;
            if (typeof closeModalOriginal === 'function') {
                const wrappedCloseModal = (...args) => {
                    const result = closeModalOriginal(...args);
                    if (!isApplyingRoute) {
                        removeRouteKeyFromLocation('profile');
                    }
                    return result;
                };
                actions.closeModal = wrappedCloseModal;
                if (typeof featureActions?.closeModal === 'function') {
                    featureActions.closeModal = wrappedCloseModal;
                }
            }

            const pageOpenActions = {
                beans: () => actions.openBeans?.(),
                coffees: () => actions.openCoffeeTypes?.(),
                gear: () => actions.openGasList?.(),
                recipes: () => actions.openRecipes?.(),
                statistics: () => actions.openStats?.(),
                moments: () => actions.openGallery?.()
            };
            const pageCloseActions = {
                beans: () => actions.closeBeans?.(),
                coffees: () => actions.closeCoffeeTypes?.(),
                gear: () => actions.closeGasList?.(),
                recipes: () => actions.closeRecipes?.(),
                statistics: () => actions.closeStats?.(),
                moments: () => actions.hideGalleryModal?.()
            };
            // "Brews" is the view shown when no page is: going there closes the current page.
            actions.openBrews = () => {
                const current = getVisiblePageKey();
                if (current) pageCloseActions[current]?.();
            };
            if (featureActions && typeof featureActions === 'object') featureActions.openBrews = actions.openBrews;

            const dispatchCardCommand = (name, payload) =>
                appCommands?.dispatch?.(name, payload, { source: 'cardRouting' });
            const cardRouting = createCardRouting({
                cards: [
                    {
                        type: 'brew',
                        overlayId: 'coffeeCardOverlay',
                        pageKey: 'brews',
                        getId: () => getCurrentCoffeeCardIdState(),
                        open: (id) => dispatchCardCommand('brews.openCard', { id, event: null, options: {} }),
                        close: () => actions.closeCoffeeCard?.(null)
                    },
                    {
                        type: 'bean',
                        overlayId: 'beanCardOverlay',
                        pageKey: 'beans',
                        getId: () => getCurrentBeanCardIdState(),
                        open: (id) => dispatchCardCommand('beans.openCard', { beanId: id, event: null, keepNavigationOrder: false }),
                        close: () => actions.closeBeanCard?.(null)
                    },
                    {
                        type: 'coffee',
                        overlayId: 'coffeeTypeCardOverlay',
                        pageKey: 'coffees',
                        getId: () => getCurrentCoffeeTypeIdState(),
                        open: (id) => dispatchCardCommand('coffees.openCard', { id, event: null }),
                        close: () => actions.closeCoffeeTypeCard?.(null)
                    },
                    {
                        type: 'recipe',
                        overlayId: 'recipeSheetOverlay',
                        pageKey: 'recipes',
                        getId: () => recipesFeature.getOpenRecipeId(),
                        open: (id) => recipesFeature.openRecipeFromBrewCard(id),
                        close: () => recipesFeature.closeRecipeSheet()
                    },
                    {
                        type: 'gear',
                        overlayId: 'gasCardOverlay',
                        pageKey: 'gear',
                        getId: () => getCurrentGasIdState(),
                        open: (id) => dispatchCardCommand('gas.openCard', { id, event: null }),
                        close: () => actions.closeGasCard?.(null)
                    }
                ],
                getCurrentPageKey: () => getVisiblePageKey() || 'brews',
                goToPage: (pageKey) => {
                    if (pageKey === 'brews') {
                        const current = getVisiblePageKey();
                        if (current) pageCloseActions[current]?.();
                        return;
                    }
                    pageOpenActions[pageKey]?.();
                }
            });

            window.addEventListener('popstate', () => {
                applyRoute(getActiveRouteKeysFromLocation(), { track: true });
                cardRouting.restoreCard();
            });
            window.addEventListener('coffee-dial-auth-ready', () => {
                applyRoute(getActiveRouteKeysFromLocation(), { track: false });
            });
            window.addEventListener('pageshow', () => {
                applyRoute(getActiveRouteKeysFromLocation(), { track: false });
            });
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) {
                    applyRoute(getActiveRouteKeysFromLocation(), { track: false });
                }
            });

            // Watch the whole body: preferences and lab results are mounted lazily, after this runs.
            const routedModalIds = new Set(routeModalIdByKey.values());
            const modalObserver = new MutationObserver((mutations) => {
                if (!mutations.some((m) => routedModalIds.has(m.target?.id))) return;
                syncRouteFromModalVisibility();
            });

            const fitHeaderNav = initHeaderNav({ getCurrentPageKey: () => getVisiblePageKey() || 'brews' });
            initPages({
                onPageChange: (pageKey) => {
                    fitHeaderNav();
                    if (isApplyingRoute) return;
                    const current = getActiveRouteKeysFromLocation();
                    const others = current.filter((key) => !PAGE_ROUTE_KEY_SET.has(key));
                    if (pageKey) {
                        if (pageKey === pendingPageKey) pendingPageKey = '';
                        if (current.includes(pageKey)) return;
                        setRoute(normalizeRouteKeys([...others, pageKey]));
                        return;
                    }
                    // No page visible: drop page keys, unless a page is still on its way.
                    if (pendingPageKey && current.includes(pendingPageKey)) return;
                    const routedPage = current.find((key) => PAGE_ROUTE_KEY_SET.has(key));
                    if (!routedPage || isAuthDeferredRouteKey(routedPage)) return;
                    setRoute(others);
                }
            });
            modalObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ['class', 'style'],
                subtree: true
            });

            const initialKeys = getActiveRouteKeysFromLocation();
            const normalizedInitialKeys = normalizeRouteKeys(initialKeys);
            const initialState = { ...(window.history.state || {}), appRouteKeys: normalizedInitialKeys };

            window.history.replaceState(initialState, document.title, buildRouteUrl(normalizedInitialKeys, window.location.search || ''));
            applyRoute(normalizedInitialKeys, { track: true });
        };

        initializeHistoryRoutes();
        bindGlobalSearchInput();

        const applyE2ESeedData = async (seed = {}) => {
            const user = seed.user || {
                uid: 'e2e-user',
                displayName: 'E2E User',
                photoURL: 'img/icon-192.png'
            };

            setCurrentUserState(user);
            setCurrentViewState('mine');
            setHasLoadedBrewsState(true);
            setHasLoadedBeansState(true);

            const authContainer = document.getElementById('authContainer');
            if (authContainer) {
                authContainer.classList.remove('invisible');
                authContainer.innerHTML = `<div class="flex items-center gap-3"><button data-action-click="openFriendsModal()" class="relative flex-shrink-0 hover:opacity-80 transition-opacity" aria-label="Open friends profile"><img src="${escapeHtml(user.photoURL)}" alt="${escapeHtml(user.displayName || 'User avatar')}" class="w-8 h-8 flex-shrink-0 rounded-full border border-coffee-200 dark:border-[#44403c]" title="${escapeHtml(user.displayName)}"></button></div>`;
            }
            document.getElementById('viewSelectorContainer')?.classList.remove('hidden');
            document.getElementById('signedOutAuthBody')?.classList.add('hidden');
            document.getElementById('signedInContent')?.classList.remove('hidden');
            document.getElementById('appBootstrapLoading')?.classList.add('hidden');

            [
                'menuAddBrewBtn',
                'headerNav',
                'menuBrewsBtn',
                'bottomNav',
                'fabAddBrewBtn',
                'menuStatsBtn',
                'menuBeansBtn',
                'menuCoffeesBtn',
                'menuGasBtn',
                'menuRecipesBtn',
                'menuGalleryBtn',
                'menuImportExportBtn',
                'menuPreferencesBtn',
                'menuHelpBtn',
                'menuHelpDivider'
            ].forEach((id) => document.getElementById(id)?.classList.remove('hidden'));

            syncFriendViewSelectValues?.('mine');

            setCoffeeTypesState(Array.isArray(seed.coffeeTypes) ? seed.coffeeTypes : []);
            setBeansState(Array.isArray(seed.beans) ? seed.beans : []);
            setCoffeesState(Array.isArray(seed.coffees) ? seed.coffees : []);
            setGasItemsState(Array.isArray(seed.gasItems) ? seed.gasItems : []);
            recipesFeature.applySeedRecipes(Array.isArray(seed.recipes) ? seed.recipes : []);

            if (seed.pinnedBrewsPreferences && typeof seed.pinnedBrewsPreferences === 'object') {
                setPinnedBrewsPreferencesState({
                    ...getPinnedBrewsPreferencesState(),
                    ...seed.pinnedBrewsPreferences
                });
            }
            if (seed.integrationPrefs && typeof seed.integrationPrefs === 'object') {
                setIntegrationPreferencesState(seed.integrationPrefs);
            }

            updateCoffeeTypeSelectors?.();
            updateBeanDropdown?.();
            updateAutocompleteLists?.();
            renderBeansTable?.();
            renderCoffeeTypesTable?.();
            renderGasTable?.();
            renderPinnedTiles?.();
            renderTable?.();
        };

        const getE2EStateSnapshot = () => ({
            isE2ESeedMode,
            counts: {
                beans: getBeansState().length,
                brews: getCoffeesState().length,
                coffeeTypes: getCoffeeTypesState().length
            }
        });

        return { handleAuthStateChanged, actions, featureActions, appCommands, appEvents, applyE2ESeedData, getE2EStateSnapshot };
};
