// Only public Firebase web configuration goes in a client build.
export function stagingSources(raw) {
    const { apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId, vapidKey, pushEnabled } = JSON.parse(raw);
    if (![apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId]
        .every(value => typeof value === 'string' && value.trim()) ||
        (pushEnabled === false
            ? vapidKey !== undefined
            : (pushEnabled !== undefined && pushEnabled !== true) || typeof vapidKey !== 'string' || !vapidKey.trim()) ||
        !/^[a-z][a-z0-9-]*-staging$/.test(projectId) ||
        authDomain !== projectId + '.firebaseapp.com' ||
        storageBucket !== projectId + '.firebasestorage.app' ||
        !/^\d+$/.test(messagingSenderId) || messagingSenderId === '669572954724' ||
        (projectId === 'coffee-dial-buzink-staging') !== (messagingSenderId === '528723526745') ||
        !/^1:\d+:web:[a-zA-Z0-9]+$/.test(appId) || appId.split(':')[1] !== messagingSenderId) {
        throw Error('Expected a separate -staging Firebase project and public web credentials');
    }
    const pushKey = pushEnabled === false ? '' : vapidKey;
    const config = JSON.stringify({ apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId });
    return source => {
        // Inspect the rest of the source separately. The approved staging ID
        // itself starts with the production ID, including in its domain and bucket.
        const configBlock = /const firebaseConfig = \{[^}]+\};/;
        const pushBlock = /const WEB_PUSH_VAPID_KEY = '[^']+';/;
        const remainder = source.replace(configBlock, '').replace(pushBlock, '');
        const productionKeys = [
            source.match(/apiKey:\s*['"]([^'"]+)['"]/)?.[1],
            source.match(/WEB_PUSH_VAPID_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1]
        ];
        if (!configBlock.test(source) || remainder.includes('coffee-dial-buzink') ||
            /WEB_PUSH_VAPID_KEY\s*=/.test(remainder) ||
            [apiKey, pushKey].some(key => productionKeys.includes(key) || key.includes('coffee-dial-buzink'))) {
            throw Error('Refusing to stage production Firebase configuration');
        }
        const result = source
            .replace(configBlock, () => 'const firebaseConfig = ' + config + ';')
            .replace(pushBlock, () => 'const WEB_PUSH_VAPID_KEY = ' + JSON.stringify(pushKey) + ';');
        if (result === source || result.includes('669572954724') ||
            productionKeys.some(key => key && result.includes(key))) {
            throw Error('Refusing to stage production Firebase configuration');
        }
        return result;
    };
}
