import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags, AttachmentBuilder } from "discord.js";
import sharp from "sharp";

const required = ["DISCORD_BOT_TOKEN", "BOTFORGE_API_SECRET", "DISCORD_GUILD_ID", "CHANNEL_LOGIN_SIGNUP_ID", "CHANNEL_APP_ACCEPTED_ID", "CHANNEL_BOTFORGE_ROLE_ID"];
for (const key of required) if (!process.env[key]) throw new Error("Missing required environment variable: " + key);
const API_URL = (process.env.BOTFORGE_API_URL || "https://botforge-api.imnotcrystalplayz.workers.dev").replace(/\/+$/, "");
const SYNC_INTERVAL = Math.max(5000, Number(process.env.BOTFORGE_SYNC_INTERVAL_MS) || 15000);
const STAFF_INTERVAL = Math.max(60000, Number(process.env.STAFF_REFRESH_INTERVAL_MS) || 300000);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const startedAt = Date.now();
let syncing = false, lastStaffRefresh = 0, statusMessageId = null, lastSyncAt = null;
let lastApiOk = false, lastError = "", pendingEvents = 0, pendingApps = 0;

function clean(value) { return String(value ?? "").replace(/[\r\n]/g, " ").replace(/@everyone|@here/g, "").slice(0, 180); }
function v2(content) { return { flags: MessageFlags.IsComponentsV2, components: [{ type: 17, accent_color: 0x009dff, components: [{ type: 10, content }] }] }; }
function textFromComponents(components = []) {
 let output = "";
 for (const component of components) {
  if (typeof component.content === "string") output += component.content + "\n";
  if (Array.isArray(component.components)) output += textFromComponents(component.components);
  if (component.accessory) output += textFromComponents([component.accessory]);
 }
 return output;
}
async function findRecentMarker(channel, marker, recentMessages = null) {
 const messages = recentMessages || [...(await channel.messages.fetch({ limit: 100 })).values()];
 return messages.find(message => textFromComponents(message.components).includes(marker)) || null;
}
async function getChannel(id) {
 const channel = await client.channels.fetch(id);
 if (!channel || !channel.isTextBased() || !("send" in channel)) throw new Error("Configured channel is missing or is not a text channel: " + id);
 if (channel.guildId !== process.env.DISCORD_GUILD_ID) throw new Error("Configured channel does not belong to the configured Discord server: " + id);
 return channel;
}
async function api(path, options = {}) {
 const response = await fetch(API_URL + path, { ...options, headers: { Authorization: "Bearer " + process.env.BOTFORGE_API_SECRET, ...(options.headers || {}) } });
 const payload = await response.json().catch(() => ({}));
 if (!response.ok) throw new Error("BotForge API " + response.status + ": " + (payload.error || response.statusText));
 return payload;
}
async function publishAccountEvent(event, channel, recentMessages) {
 const marker = "BFDM_EVENT_ID:" + event.id;
 if (!await findRecentMarker(channel, marker, recentMessages)) {
  const signup = event.event_type === "SIGNUP";
  const lines = [signup ? "# ACCOUNT SIGN UP" : "# ACCOUNT LOGIN", "", "**User:** " + clean(event.display_name), "**Ping Tag:** <@" + event.discord_id + ">", "**Account ID:** " + clean(event.account_id)];
  if (!signup) lines.push("**Login Count:** " + Number(event.login_count || 0));
  lines.push("", "-# " + marker);
  const sent = await channel.send({ ...v2(lines.join("\n")), allowedMentions: { parse: [], users: [event.discord_id] } });
  recentMessages.unshift(sent);
 }
 return event.id;
}
function appTable(seed) {
 const rows = [];
 for (let row = 0; row < 4; row++) rows.push("│ " + Array.from({length:4},(_,col)=>("/"+seed+"/"+(row*4+col+1)).padEnd(8," ")).join(" │ ") + " │");
 return ["┌──────────┬──────────┬──────────┬──────────┐",...rows,"└──────────┴──────────┴──────────┴──────────┘"].join("\n");
}
async function createPngChunks(seed) {
 const response = await fetch(API_URL + "/bps/generate?seed=" + encodeURIComponent(seed));
 if (!response.ok) throw new Error("BPS image generation failed: HTTP " + response.status);
 const source = Buffer.from(await response.arrayBuffer());
 const png = await sharp(source).resize(256,256,{fit:"fill"}).png().toBuffer();
 const chunks = [];
 for (let row=0; row<4; row++) for (let col=0; col<4; col++) {
  chunks.push(await sharp(png).extract({left:col*64,top:row*64,width:64,height:64}).png().toBuffer());
 }
 return chunks;
}
async function publishPngChunks(app, channel, recentMessages) {
 if (app.chunksStored) return [];
 const marker = "BFDM_BPS_CHUNKS:" + app.seed;
 const found = recentMessages.filter(message => textFromComponents(message.components).includes(marker));
 if (found.length >= 2) return found.slice(0,2).map(message=>message.id);
 const chunks = await createPngChunks(app.seed);
 const ids = [];
 for (let group=0; group<2; group++) {
  const files = chunks.slice(group*8,group*8+8).map((buffer,index)=>new AttachmentBuilder(buffer,{name:app.seed+"-"+String(group*8+index+1).padStart(2,"0")+".png"}));
  const label = group === 0 ? "1/2" : "2/2";
  const message = await channel.send({ ...v2("# BPS PNG STORAGE · " + clean(app.name) + "\nSeed: " + app.seed + " · Chunks " + (group*8+1) + "–" + (group*8+8) + "\n-# " + marker + ":" + label), files, allowedMentions:{parse:[]} });
  ids.push(message.id);
  recentMessages.unshift(message);
 }
 return ids;
}
async function retrieveBpsPng(seed, channel) {
 const data = await api("/api/bfdm/chunks/" + encodeURIComponent(seed));
 const buffers = [];
 for (const messageId of data.messageIds) {
  const message = await channel.messages.fetch(messageId);
  const attachments = [...message.attachments.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  for (const attachment of attachments) {
   const response = await fetch(attachment.url);
   if (!response.ok) throw new Error("Unable to retrieve BPS attachment " + attachment.name);
   buffers.push(Buffer.from(await response.arrayBuffer()));
  }
 }
 if (buffers.length !== 16) throw new Error("Expected 16 PNG chunks; found " + buffers.length);
 const composites = buffers.map((input,i)=>({input,left:(i%4)*64,top:Math.floor(i/4)*64}));
 return sharp({create:{width:256,height:256,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(composites).png().toBuffer();
}
async function publishApp(app, channel, recentMessages) {
 const marker = "BFDM_APP_ID:" + app.appId;
 let message = await findRecentMarker(channel, marker, recentMessages);
 if (!message) {
  const content = ["# " + clean(app.name) + "  ·  " + app.seed,"","**App ID**  " + clean(app.appId),"**Owner**  " + clean(app.ownerDisplayName) + " · @" + clean(app.ownerUsername),"","## BPS IMAGE MAP","",appTable(app.seed),"","-# 256×256 PNG · 16 lossless 64×64 PNG chunks · " + marker].join("\n");
  message = await channel.send({ ...v2(content), allowedMentions:{parse:[]} });
  recentMessages.unshift(message);
 }
 const chunkMessageIds = await publishPngChunks(app,channel,recentMessages);
 return {appId:app.appId,messageId:message.id,seed:app.seed,chunkMessageIds};
}
function formatStaff(staff) {
 const owner=staff.find(p=>p.role==="OWNER"), mods=staff.filter(p=>p.role==="MOD"), admins=staff.filter(p=>p.role==="ADMIN"), devs=staff.filter(p=>p.role==="DEVELOPER");
 const lines=["# FORGERS AND DEVELOPERS","",owner?"**OWNER** · "+clean(owner.displayName)+" · <@"+owner.discordId+">":"**OWNER** · Not found",""];
 for(const [name,items] of [["MODERATORS",mods],["ADMINISTRATORS",admins],["DEVELOPERS",devs.slice(0,24)]]) {
  lines.push("**"+name+"**");
  for(const person of items) lines.push("• "+clean(person.displayName)+" · <@"+person.discordId+">");
  if(!items.length) lines.push("• None");
  lines.push("");
 }
 if(devs.length>24) lines.push("• +"+(devs.length-24)+" more");
 lines.push("-# BFDM_STAFF_DIRECTORY");
 return lines.join("\n");
}
async function updatePersistent(channel, marker, knownId, content) {
 let message=null;
 if(knownId) try { message=await channel.messages.fetch(knownId); } catch {}
 if(!message) message=await findRecentMarker(channel,marker);
 if(message) await message.edit({components:v2(content).components,allowedMentions:{parse:[]}});
 else message=await channel.send({...v2(content),allowedMentions:{parse:[]}});
 return message.id;
}
async function updateStatus(channel, knownId) {
 const uptime=Math.floor((Date.now()-startedAt)/1000);
 const content=["# BFDM · LIVE SYSTEM STATUS","","**BFDM Process**  ·  ONLINE","**Discord Gateway**  ·  "+(client.isReady()?"CONNECTED":"DISCONNECTED"),"**BotForge API**  ·  "+(lastApiOk?"ONLINE":"DEGRADED"),"**Last Successful Sync**  ·  "+(lastSyncAt?new Date(lastSyncAt).toISOString():"Waiting"),"**Pending Account Events**  ·  "+pendingEvents,"**Apps Awaiting Processing**  ·  "+pendingApps,"**Uptime**  ·  "+uptime+" seconds",lastError?"**Latest Error**  ·  "+clean(lastError):"","-# BFDM_LIVE_STATUS"].filter(Boolean).join("\n");
 return updatePersistent(channel,"BFDM_LIVE_STATUS",knownId||statusMessageId,content);
}
async function sync() {
 if(syncing||!client.isReady()) return;
 syncing=true;
 let statusChannel=null;
 try {
  const [loginChannel,appChannel]=await Promise.all([getChannel(process.env.CHANNEL_LOGIN_SIGNUP_ID),getChannel(process.env.CHANNEL_APP_ACCEPTED_ID)]);
  statusChannel=await getChannel(process.env.CHANNEL_BOTFORGE_ROLE_ID);
  const data=await api("/api/bfdm/sync");
  lastApiOk=true; lastError=""; lastSyncAt=Date.now();
  pendingEvents=(data.events||[]).length; pendingApps=(data.apps||[]).length;
  const [loginRecent,appRecent]=await Promise.all([loginChannel.messages.fetch({limit:100}),appChannel.messages.fetch({limit:100})]);
  const loginMessages=[...loginRecent.values()], appMessagesRecent=[...appRecent.values()];
  const eventIds=[],appMessages=[],appChunkMessages=[];
  for(const event of data.events||[]) eventIds.push(await publishAccountEvent(event,loginChannel,loginMessages));
  for(const app of data.apps||[]) {
   const result=await publishApp(app,appChannel,appMessagesRecent);
   appMessages.push({appId:result.appId,messageId:result.messageId});
   if(result.chunkMessageIds.length===2) appChunkMessages.push({seed:result.seed,messageIds:result.chunkMessageIds});
  }
  let staffMessageId;
  const now=Date.now(), staffInterval=Math.max(60000,Number(data.staffRefreshIntervalMs)||STAFF_INTERVAL);
  if(!lastStaffRefresh||now-lastStaffRefresh>=staffInterval) {
   staffMessageId=await updatePersistent(statusChannel,"BFDM_STAFF_DIRECTORY",data.staffMessageId,formatStaff(data.staff||[]));
   lastStaffRefresh=now;
  }
  statusMessageId=await updateStatus(statusChannel,data.statusMessageId);
  await api("/api/bfdm/ack",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventIds,appMessages,appChunkMessages,staffMessageId,statusMessageId})});
  client.user.setActivity("BotForge data",{type:ActivityType.Watching});
 } catch(error) {
  lastApiOk=false; lastError=error?.message||String(error);
  console.error("[BFDM sync]",error);
  if(statusChannel) try { statusMessageId=await updateStatus(statusChannel,statusMessageId); } catch(statusError) { console.error("[BFDM status]",statusError); }
 } finally { syncing=false; }
}
client.once(Events.ClientReady,async ready=>{console.log("[BFDM] Online as "+ready.user.tag);await sync();setInterval(sync,SYNC_INTERVAL);});
client.login(process.env.DISCORD_BOT_TOKEN);
export { retrieveBpsPng };
