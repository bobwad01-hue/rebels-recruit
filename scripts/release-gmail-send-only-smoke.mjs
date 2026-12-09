import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const scopes=read('app/api/google/connect/route.ts');
const callback=read('app/api/google/callback/route.ts');
const mode=read('lib/gmail-feature-mode.ts');
assert(scopes.includes('gmail.send'),'Gmail send permission must remain');
assert(!scopes.includes('gmail.readonly'),'New OAuth connections must not request restricted read access');
assert(callback.includes("gmail:['https://www.googleapis.com/auth/gmail.send'].join(' ')"),'OAuth callback must request send-only scope');
assert(callback.includes("return redirect(req,'unexpected-read-permission'")&&callback.includes('!isSendOnlyGmailScope(tokens.scope||SCOPES[saved.service])'),'Callback rejects any extra grant');
assert(scopes.includes('!isSendOnlyGmailScope(data.scope)')&&scopes.includes("failure('legacy-grant')"),'Legacy grants must be retired before reconnecting');
const workspaceToken=read('lib/google-workspace.ts');
assert(workspaceToken.includes('!isSendOnlyGmailScope(data.scope)')&&workspaceToken.includes('!isSendOnlyGmailScope(grantedScopes)'),'Legacy or unexpectedly broad grants cannot be used');
const disconnect=read('app/api/google/disconnect/route.ts');
assert(disconnect.indexOf('await revokeGoogleRefreshToken(refreshToken)')<disconnect.indexOf('.delete()')&&read('lib/google-token-revoke.ts').includes('https://oauth2.googleapis.com/revoke'),'Google revocation precedes local deletion');
assert(!callback.includes('startGmailWatch(user.id)'),'New OAuth connections must not start watches');
assert(mode.includes('GMAIL_INBOX_MONITORING_ENABLED = false'),'Read access must be disabled by default');
for(const path of [
 'app/api/google/gmail/sync/route.ts','app/api/google/gmail/watch/route.ts',
 'app/api/google/gmail/push/route.ts','app/api/cron/gmail-watch/route.ts',
 'app/api/google/gmail/backfill-sent/route.ts','lib/gmail-inbound.ts'
]){
 assert(read(path).includes('!GMAIL_INBOX_MONITORING_ENABLED'),path+' must block inbox access');
}
assert(!JSON.stringify(JSON.parse(read('vercel.json')).crons||[]).includes('/api/cron/gmail-watch'),'No Gmail watch cron scheduled');
assert(!read('app/layout.tsx').includes('<GmailInboundSync/>'),'Browser must not scan Gmail');
assert(read('lib/reply-to-production-test.ts').includes('if(!GMAIL_INBOX_MONITORING_ENABLED)return null'),'Reply-To pilot must be disabled');
const send=read('app/api/google/gmail/send/route.ts');
assert(send.includes('/gmail/v1/users/me/messages/send'),'Sending must remain operational');
assert(!send.includes('/gmail/v1/users/me/profile'),'Send-only flow must not call a restricted Gmail profile endpoint');
assert(send.includes("type:'Email Sent'"),'Outgoing recruiting activity must still be logged');
assert(send.includes('if(!GMAIL_INBOX_MONITORING_ENABLED&&(sentInteractionId||recruitingInteractionId||recruitingMessageId||previewOnly))'),'Read-dependent thread continuation must be blocked');
assert(read('app/api/google/gmail/manual-send/route.ts').includes('/gmail/v1/users/me/messages/send'),'Manual send must remain operational');
assert(read('components/GoogleWorkspaceSettings.tsx').includes('Gmail — sending only'),'Settings must accurately describe scope');
const privacy=read('app/privacy/page.tsx');
assert(privacy.includes('AES-256-GCM encryption')&&privacy.includes('Encryption in transit')&&privacy.includes('Encryption at rest')&&privacy.includes('Restricted credential access')&&privacy.includes('generalized AI or machine-learning models'),'Privacy policy discloses concrete Google data safeguards');
assert(privacy.includes('Coach replies arrive directly in your Gmail inbox'),'Privacy policy must describe manual reply logging');
assert(!privacy.includes('also requests read-only Gmail access'),'Privacy policy must not promise retired restricted scope');
console.log('Gmail send-only OAuth, disabled inbox paths, normal replies and activity smoke passed.');

const googleWorkspace=read('components/AthleteEmailWorkspace.tsx'),googleSettings=read('components/GoogleWorkspaceSettings.tsx'),googleCheck=read('app/api/google/gmail/check/route.ts');
assert(googleWorkspace.includes("label:'Google Connection'")&&googleWorkspace.includes("tab==='google'")&&googleWorkspace.includes('previewReadOnly?'),'New tab and read-only preview guard');
assert(googleSettings.includes("encodeURIComponent('/compose-email?tab=google')")&&googleSettings.includes('Reconnect Gmail')&&googleSettings.includes('Connect Gmail'),'OAuth returns to the connection tab');
assert(scopes.includes("prompt:'select_account consent'")&&callback.includes("if(oauthError)return redirect(req,oauthError==='access_denied'?'cancelled':'oauth-error',returnTo)"),'Account choice and cancellation return');
assert(googleCheck.includes("getGoogleAccessToken(user.id,'gmail')")&&!googleCheck.includes('messages/send')&&!googleCheck.includes('accessToken'),'Check uses authenticated user and does not send or expose tokens');
assert(read('components/RecruitingQuickComposer.tsx').includes('href="/compose-email?tab=google"')&&googleWorkspace.includes("hidden={tab!=='compose'}"),'Composer links directly to connection and stays mounted');
assert(callback.includes('statusUpdate.google_email=null'),'Reconnect clears stale sender identity');
console.log('Recruiting Email Google Connection tab source checks passed.');

// Exercise the exact production scope predicate without reading credentials.
const scopeModule=await import('data:text/javascript;base64,'+Buffer.from(mode.replace(/: string \| null \| undefined/g,'').replace(/: boolean/g,'')).toString('base64'));
const sendScope='https://www.googleapis.com/auth/gmail.send';
assert.equal(scopeModule.isSendOnlyGmailScope(sendScope),true);
assert.equal(scopeModule.isSendOnlyGmailScope('  '+sendScope+'  '),true);
for(const scope of [null,'',sendScope+' https://www.googleapis.com/auth/gmail.readonly',sendScope+' https://www.googleapis.com/auth/gmail.metadata','https://mail.google.com/',sendScope+' openid'])assert.equal(scopeModule.isSendOnlyGmailScope(scope),false);
console.log('Exact send-only scope, token revocation and Google data protection disclosures checked.');
