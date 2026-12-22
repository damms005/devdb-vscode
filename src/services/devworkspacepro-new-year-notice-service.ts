import * as path from 'path';
import * as vscode from 'vscode';
import { PRICING_URL } from './devworkspacepro-notification-service';
import { getNonce, NOTICES_FOLDER, NoticeWebview, renderNoticeTemplate } from './html';
import { userWantsProNotices } from './notice-opt-outs';

/**
 * DevWorkspace Pro New Year deal full page. Set these values before release:
 * the code, the percent and the end time must match the Polar discount code.
 * The values below are placeholders.
 */
export const NEW_YEAR_DEAL = {
	code: 'NEWYEAR2027',
	percentOff: 40,
	/** The code stops working at this time (UTC). */
	endsAt: Date.UTC(2027, 0, 31, 23, 0),
};

/** Plan list prices in USD (devworkspacepro.com config/black-friday.php). */
export const NEW_YEAR_PLANS = [
	{ name: 'Monthly', listPrice: 9 },
	{ name: 'Yearly', listPrice: 95 },
	{ name: 'Lifetime', listPrice: 499 },
] as const;

/** Own key, so users who saw the Black Friday page see it too. It shows once per user, in every workspace. */
export const NEW_YEAR_CONTENT_VERSION = '2027-new-year';
export const NEW_YEAR_CONTENT_VERSION_KEY = 'devworkspacepro.newYearNotice.contentVersion';
export const NEW_YEAR_URL = PRICING_URL;
export const NEW_YEAR_TEMPLATE = 'devworkspacepro/notice-new-year.html';
export const NEW_YEAR_VIEW_TYPE = 'devworkspacepro-new-year-notice';
const DELAY_MS = 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface ShowOptions {
	/** A full-page promo was already shown on this launch: stay pending for a later launch. */
	fullPagePromoShownThisLaunch?: boolean;
	now?: Date;
}

export function shouldShowNewYearNotice(context: vscode.ExtensionContext, now: Date = new Date()): boolean {
	return now.getTime() < NEW_YEAR_DEAL.endsAt
		&& context.globalState.get<string>(NEW_YEAR_CONTENT_VERSION_KEY) !== NEW_YEAR_CONTENT_VERSION;
}

/**
 * Shows the New Year page once, until the code ends.
 * Only `Devdb.showProNotices` stops it. Returns true when it will show on this launch.
 */
export async function showNewYearNotice(context: vscode.ExtensionContext, options: ShowOptions = {}): Promise<boolean> {
	if (options.fullPagePromoShownThisLaunch || !userWantsProNotices() || !shouldShowNewYearNotice(context, options.now)) {
		return false;
	}

	await context.globalState.update(NEW_YEAR_CONTENT_VERSION_KEY, NEW_YEAR_CONTENT_VERSION);
	setTimeout(() => createNewYearWebview(context), DELAY_MS);

	return true;
}

/** Dev preview: shows the page without any gating. */
export function previewNewYearNotice(context: vscode.ExtensionContext) {
	createNewYearWebview(context);
}

function createNewYearWebview(context: vscode.ExtensionContext) {
	const panel = vscode.window.createWebviewPanel(
		NEW_YEAR_VIEW_TYPE,
		`New Year deal: ${NEW_YEAR_DEAL.percentOff}% off DevWorkspace Pro`,
		vscode.ViewColumn.One,
		{
			enableScripts: true,
			retainContextWhenHidden: false,
			localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, NOTICES_FOLDER))],
		},
	);

	panel.webview.html = getNewYearNoticeHtml(panel.webview, getNonce(), context.extensionPath);

	panel.iconPath = {
		light: vscode.Uri.file(context.asAbsolutePath('resources/devdb.png')),
		dark: vscode.Uri.file(context.asAbsolutePath('resources/devdb.png')),
	};

	panel.webview.onDidReceiveMessage(
		message => {
			switch (message.command) {
				case 'seeOffer':
					vscode.env.openExternal(vscode.Uri.parse(NEW_YEAR_URL));
					panel.dispose();
					break;
				case 'copyCode':
					vscode.env.clipboard.writeText(NEW_YEAR_DEAL.code);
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

/** "$5.40" for 5.4, "$57" for 57. */
export function formatUsd(amount: number): string {
	const cents = Math.round(amount * 100);
	return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/** "Jan 31, 23:00 UTC" */
export function formatEndsAt(epochMs: number): string {
	const date = new Date(epochMs);
	const time = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
	return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${time} UTC`;
}

export function getNewYearNoticeHtml(webview: NoticeWebview, nonce: string, extensionPath: string): string {
	const vars: Record<string, string | number> = {
		discountCode: NEW_YEAR_DEAL.code,
		percentOff: NEW_YEAR_DEAL.percentOff,
		endsAt: formatEndsAt(NEW_YEAR_DEAL.endsAt),
	};
	for (const plan of NEW_YEAR_PLANS) {
		const key = plan.name.toLowerCase();
		vars[`${key}Sale`] = formatUsd(plan.listPrice * (100 - NEW_YEAR_DEAL.percentOff) / 100);
		vars[`${key}List`] = formatUsd(plan.listPrice);
	}

	return renderNoticeTemplate(extensionPath, webview, nonce, NEW_YEAR_TEMPLATE, vars);
}
