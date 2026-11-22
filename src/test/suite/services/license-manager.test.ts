import { createFakeExtensionContext } from '../vscode-stub';
import * as assert from 'assert';
import * as http from 'http';
import { AddressInfo } from 'net';
import { machineId } from 'node-machine-id';
import { LicenseManager } from '../../../services/license/license-manager';

const STORAGE_KEY = 'devdb-pro-license';
const SUPPORT_URL = 'https://docs.devdbpro.com/pro-and-licensing#get-help';

type FakeResponse = { status: number, body: Record<string, unknown> };

describe('License manager', () => {
	let server: http.Server;
	let nextResponse: FakeResponse;
	let lastRequest: { path: string, body: Record<string, unknown> } | undefined;
	let originalApiBase: string | undefined;

	before(async () => {
		server = http.createServer((request, response) => {
			let raw = '';
			request.on('data', chunk => { raw += chunk; });
			request.on('end', () => {
				lastRequest = { path: request.url ?? '', body: JSON.parse(raw || '{}') };
				response.writeHead(nextResponse.status, { 'Content-Type': 'application/json' });
				response.end(JSON.stringify(nextResponse.body));
			});
		});
		await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
		originalApiBase = process.env.DEVDB_LICENSE_API_BASE;
		process.env.DEVDB_LICENSE_API_BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/license`;
	});

	after(async () => {
		process.env.DEVDB_LICENSE_API_BASE = originalApiBase;
		await new Promise(resolve => server.close(resolve));
	});

	beforeEach(() => {
		lastRequest = undefined;
	});

	async function managerWithStoredLicense() {
		const { context, secrets } = createFakeExtensionContext();
		const currentMachineId = await machineId();
		secrets.set(STORAGE_KEY, JSON.stringify({ token: 'DEVDBY-KEY', expires_at: '2126-02-21T14:50:33Z', machine_id: currentMachineId, status: 'granted' }));
		return { manager: new LicenseManager(context.secrets), secrets, currentMachineId };
	}

	it('frees this device on the server, then removes the stored license', async () => {
		const { manager, secrets, currentMachineId } = await managerWithStoredLicense();
		nextResponse = { status: 200, body: { status: 'deactivated', message: 'Device deactivated. You can now activate the license on another device.' } };

		const result = await manager.deactivateLicense();

		assert.deepStrictEqual(lastRequest, { path: '/api/license/deactivate', body: { license: 'DEVDBY-KEY', machine_id: currentMachineId } });
		assert.deepStrictEqual(result, { success: true, message: 'Device deactivated. You can now activate the license on another device.' });
		assert.strictEqual(secrets.has(STORAGE_KEY), false);
	});

	it('keeps the stored license and gives the support link when the server fails to deactivate', async () => {
		const { manager, secrets } = await managerWithStoredLicense();
		nextResponse = { status: 500, body: { status: 'error', message: 'Failed to deactivate this device. Try again, or contact support.', support_url: SUPPORT_URL } };

		const result = await manager.deactivateLicense();

		assert.deepStrictEqual(result, { success: false, message: 'Failed to deactivate this device. Try again, or contact support.', supportUrl: SUPPORT_URL });
		assert.strictEqual(secrets.has(STORAGE_KEY), true);
	});

	it('removes the stored license when the server holds no slot for this device', async () => {
		const { manager, secrets } = await managerWithStoredLicense();
		nextResponse = { status: 404, body: { status: 'not_activated', message: 'This device is not activated on this license' } };

		const result = await manager.deactivateLicense();

		assert.strictEqual(result.success, true);
		assert.strictEqual(secrets.has(STORAGE_KEY), false);
	});

	it('keeps the stored license when the server has no deactivate endpoint', async () => {
		const { manager, secrets } = await managerWithStoredLicense();
		nextResponse = { status: 404, body: { message: 'The route api/license/deactivate could not be found.' } };

		const result = await manager.deactivateLicense();

		assert.strictEqual(result.success, false);
		assert.strictEqual(secrets.has(STORAGE_KEY), true);
	});

	it('shows the device count and support link when the activation limit is reached', async () => {
		const { context, secrets } = createFakeExtensionContext();
		const message = 'License activation limit reached: 2 of 2 devices used. To free a device, run "DevDb Pro: Manage License" > "Deactivate this device" on that device, or contact support.';
		nextResponse = { status: 400, body: { status: 'error', message, activations: 2, max_activations: 2, support_url: SUPPORT_URL } };

		const result = await new LicenseManager(context.secrets).activateLicense('DEVDBY-KEY');

		assert.deepStrictEqual(result, { success: false, message, supportUrl: SUPPORT_URL });
		assert.strictEqual(secrets.has(STORAGE_KEY), false);
	});
});
