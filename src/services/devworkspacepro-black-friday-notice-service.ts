import * as path from 'path';
import * as vscode from 'vscode';
import { getNonce, NOTICES_FOLDER, NoticeWebview, renderNoticeTemplate } from './html';
import { userWantsProNotices } from './notice-opt-outs';

/**
 * DevWorkspace Pro Black Friday 2026 full page. It has its own key, so users who
 * saw the v2 showcase see it too. It shows once per user, in every workspace.
 */
export const BLACK_FRIDAY_CONTENT_VERSION = '2026-black-friday';
export const BLACK_FRIDAY_CONTENT_VERSION_KEY = 'devworkspacepro.blackFridayNotice.contentVersion';
/** The code stops working at this time: Dec 9, 23:00 UTC (devworkspacepro.com config/black-friday.php). */
export const BLACK_FRIDAY_ENDS_AT = Date.UTC(2026, 11, 9, 23, 0);
export const BLACK_FRIDAY_CODE = 'BLACKFRIDAY40OFF';
export const BLACK_FRIDAY_URL = 'https://devworkspacepro.com/black-friday?ref=ide';
export const BLACK_FRIDAY_TEMPLATE = 'devworkspacepro/notice-black-friday.html';
export const BLACK_FRIDAY_VIEW_TYPE = 'devworkspacepro-black-friday-notice';
const DELAY_MS = 1000;

interface ShowOptions {
	/** A full-page promo was already shown on this launch: stay pending for a later launch. */
	fullPagePromoShownThisLaunch?: boolean;
	now?: Date;
}

export function shouldShowBlackFridayNotice(context: vscode.ExtensionContext, now: Date = new Date()): boolean {
	return now.getTime() < BLACK_FRIDAY_ENDS_AT
		&& context.globalState.get<string>(BLACK_FRIDAY_CONTENT_VERSION_KEY) !== BLACK_FRIDAY_CONTENT_VERSION;
}

/**
 * Shows the Black Friday full page once, until the code ends.
 * Only `Devdb.showProNotices` stops it. Returns true when it will show on this launch.
 */
export async function showBlackFridayNotice(context: vscode.ExtensionContext, options: ShowOptions = {}): Promise<boolean> {
	if (options.fullPagePromoShownThisLaunch || !userWantsProNotices() || !shouldShowBlackFridayNotice(context, options.now)) {
		return false;
	}

	await context.globalState.update(BLACK_FRIDAY_CONTENT_VERSION_KEY, BLACK_FRIDAY_CONTENT_VERSION);
	setTimeout(() => createBlackFridayWebview(context), DELAY_MS);

	return true;
}

/** Dev preview: shows the page without any gating. */
export function previewBlackFridayNotice(context: vscode.ExtensionContext) {
	createBlackFridayWebview(context);
}

function createBlackFridayWebview(context: vscode.ExtensionContext) {
	const panel = vscode.window.createWebviewPanel(
		BLACK_FRIDAY_VIEW_TYPE,
		'Black Friday: 40% off DevWorkspace Pro',
		vscode.ViewColumn.One,
		{
			enableScripts: true,
			retainContextWhenHidden: false,
			localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, NOTICES_FOLDER))],
		},
	);

	panel.webview.html = getBlackFridayNoticeHtml(panel.webview, getNonce(), context.extensionPath);

	panel.iconPath = {
		light: vscode.Uri.file(context.asAbsolutePath('resources/devdb.png')),
		dark: vscode.Uri.file(context.asAbsolutePath('resources/devdb.png')),
	};

	panel.webview.onDidReceiveMessage(
		message => {
			switch (message.command) {
				case 'seeOffer':
					vscode.env.openExternal(vscode.Uri.parse(BLACK_FRIDAY_URL));
					panel.dispose();
					break;
				case 'copyCode':
					vscode.env.clipboard.writeText(BLACK_FRIDAY_CODE);
					break;
				case 'close':
					panel.dispose();
					break;
			}
		},
		undefined,
		context.subscriptions,
	);
}

export function getBlackFridayNoticeHtml(webview: NoticeWebview, nonce: string, extensionPath: string): string {
	return renderNoticeTemplate(extensionPath, webview, nonce, BLACK_FRIDAY_TEMPLATE, { discountCode: BLACK_FRIDAY_CODE });
}
