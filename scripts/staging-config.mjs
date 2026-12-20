// Only public Firebase web configuration goes in a client build.
export function stagingSources(raw) {
    const { apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId, vapidKey } = JSON.parse(raw);
    if (![apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId, vapidKey]
        .every(value => typeof value === 'string' && value.trim()) ||
        !/^[a-z][a-z0-9-]*-staging$/.test(projectId) ||
        authDomain !== projectId + '.firebaseapp.com' ||
        storageBucket !== projectId + '.firebasestorage.app' ||
        !/^\d+$/.test(messagingSenderId) || messagingSenderId === '669572954724' ||
        !appId.startsWith('1:' + messagingSenderId + ':web:')) {
        throw Error('Expected a separate -staging Firebase project and public web credentials');
    }
    const config = JSON.stringify({ apiKey, projectId, appId, storageBucket, authDomain, messagingSenderId });
    return source => {
        const result = source
            .replace(/const firebaseConfig = \{[^}]+\};/, () => 'const firebaseConfig = ' + config + ';')
            .replace(/const WEB_PUSH_VAPID_KEY = '[^']+';/, () => 'const WEB_PUSH_VAPID_KEY = ' + JSON.stringify(vapidKey) + ';');
        if (result === source || result.includes('coffee-dial-buzink') || result.includes('669572954724')) {
            throw Error('Refusing to stage production Firebase configuration');
        }
        return result;
    };
}
