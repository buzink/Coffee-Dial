// Read-only. Uses the active gcloud account or workload identity. Outputs aggregates only.
import { execFileSync } from 'node:child_process';
const project = 'coffee-dial-buzink';
const token = execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
async function read(url, params = {}) {
    const response = await fetch(url + '?' + new URLSearchParams(params), {
        headers: { Authorization: 'Bearer ' + token, 'x-goog-user-project': project },
        signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error(new URL(url).hostname + ' HTTP ' + response.status);
    return response.json();
}
const monitoring = 'https://monitoring.googleapis.com/v3/projects/' + project;
const firestore = 'https://firestore.googleapis.com/v1/projects/' + project;
const database = firestore + '/databases/(default)';
const transfer = 'https://storagetransfer.googleapis.com/v1/transferJobs/coffee-dial-photos-daily';
const end = Date.now() - 300000;
async function count(operation) {
    const params = {
        filter: 'metric.type="firestore.googleapis.com/document/' + operation + '_ops_count" AND resource.labels.database_id="(default)"',
        'interval.startTime': new Date(end - 86400000).toISOString(),
        'interval.endTime': new Date(end).toISOString()
    };
    let total = 0;
    do {
        const page = await read(monitoring + '/timeSeries', params);
        for (const series of page.timeSeries || []) {
            for (const point of series.points) total += Number(point.value.int64Value);
        }
        params.pageToken = page.nextPageToken;
    } while (params.pageToken);
    return total;
}
const checks = {
    database: async () => {
        const db = await read(database);
        return db.deleteProtectionState === 'DELETE_PROTECTION_ENABLED' &&
            db.pointInTimeRecoveryEnablement === 'POINT_IN_TIME_RECOVERY_ENABLED';
    },
    schedules: async () => {
        const { backupSchedules: rows = [] } = await read(database + '/backupSchedules');
        return rows.some(r => r.dailyRecurrence && r.retention === '2592000s') &&
            rows.some(r => r.weeklyRecurrence?.day === 'SUNDAY' && r.retention === '7257600s');
    },
    recentBackup: async () => {
        const { backups = [] } = await read(firestore + '/locations/eur3/backups');
        return backups.some(b => b.database === 'projects/' + project + '/databases/(default)' &&
            b.state === 'READY' && Date.parse(b.snapshotTime) > Date.now() - 36 * 3600000);
    },
    photos: async () => {
        const job = await read(transfer, { projectId: project });
        if (job.status !== 'ENABLED' || !job.latestOperationName) return false;
        const op = await read('https://storagetransfer.googleapis.com/v1/' + job.latestOperationName);
        return op.metadata.status === 'SUCCESS' && Date.parse(op.metadata.endTime) > Date.now() - 36 * 3600000;
    },
    reads: () => count('read'), writes: () => count('write'), deletes: () => count('delete'),
    alertPolicies: async () => (await read(monitoring + '/alertPolicies')).alertPolicies?.filter(p => p.enabled).length || 0
};
const result = { project, intervalHours: 24, end: new Date(end).toISOString() };
await Promise.all(Object.entries(checks).map(async ([name, check]) => {
    try {
        result[name] = await check();
        if (result[name] === false || (name === 'alertPolicies' && !result[name])) process.exitCode = 1;
    } catch (e) {
        result[name] = e.message;
        process.exitCode = 1;
    }
}));
console.log(JSON.stringify(result, null, 2));
