/* =================== AI connector: local Llama first, then Claude, then scripted =================== */
/* Local: Ollama on this computer (http://localhost:11434). Works when the Studio is opened from the local site.
   claude.ai pages cannot reach localhost, so there the Studio falls back to Claude. Nothing leaves the laptop on the local path. */
const OLLAMA="http://localhost:11434";
/* Used only until the student's model list loads. Gemini 2.5 is legacy on the Gemini API; check
   https://ai.google.dev/gemini-api/docs/models each term. */
const GEMINI_FALLBACK="gemini-3.5-flash-lite";
const AI={provider:null,model:null,label:"",models:[],sample:null};
function pickLocalModel(names){const want=(ST.settings&&ST.settings.localModel)||"";if(want&&names.includes(want))return want;return names.find(n=>/llama3\.1|llama3|llama/i.test(n))||names[0]||null;}
/* Where this class gets its AI (class setting): "student" = each person's own key, "usf" = the course's model on the
   server, "off" = none. The server enforces it too: other AI addresses are blocked and its AI routes refuse. */
function aiSource(){const f=(window.CAI_BOOT&&window.CAI_BOOT.class&&window.CAI_BOOT.class.features)||{};return ["usf","off"].includes(f.aiSource)?f.aiSource:"student";}
/* A person's own key is used only after they accept the short notice on the Account page. */
const noticeSlot=()=>"cai-ai-notice:"+uidPart();
function keyNoticeOK(){try{return localStorage.getItem(noticeSlot())==="1";}catch(e){return false;}}
function setKeyNotice(on){try{if(on)localStorage.setItem(noticeSlot(),"1");else localStorage.removeItem(noticeSlot());}catch(e){}}
function aiGoes(){return AI.provider==="byok"?"Each prompt goes from this browser to "+aiDestination()+", to get an answer.":AI.provider==="server"?"Each prompt goes through our server to the course's own AI, to get an answer.":AI.provider==="ollama"?"Each prompt goes to the AI on this computer, to get an answer.":aiSource()==="off"?"AI is off in this class, so nothing is sent to one.":"";}
/* Looking for a local model that isn't there logs an error, so the page looks only after someone asks for one. */
const onThisComputer=()=>/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const wantsLocalAI=()=>{try{return localStorage.getItem("cai-local-ai")==="on";}catch(e){return false;}};
async function useLocalAI(){if(window.CAI_BOOT||!onThisComputer())return false;await detectAI(true);const ok=AI.provider==="ollama";if(ok){try{localStorage.setItem("cai-local-ai","on");}catch(e){}await reconnectAI();}
  toast(ok?"Connected to "+AI.model:"Ollama isn't running on this computer. Start it, then try again.");return ok;}
async function detectAI(ask){
  if(window.CAI_BOOT&&aiSource()!=="student"){const on=aiSource()==="usf"&&!!window.CAI_BOOT.ai&&!courseDown;AI.vendor=null;AI.model=null;AI.provider=on?"server":null;AI.label=on?"Course AI":"";window.CAI_AI_LABEL=on?"the course AI":"";return;}
  if(window.CAI_BOOT){const p=getProvider(),k=getKey(p),base=providerBase(p);
    const model=getModelPref(p)||(p==="gemini"?GEMINI_FALLBACK:"");
    if(keyNoticeOK()&&model&&(k||p==="custom"&&base)){
      AI.provider="byok";AI.vendor=p;AI.model=model;AI.label=PROVIDERS[p].short+" ("+model+")";window.CAI_AI_LABEL=PROVIDERS[p].short;return;
    }
    AI.vendor=null;AI.model=null;window.CAI_AI_LABEL="";
    if(window.CAI_BOOT.ai){AI.provider="server";AI.label="Course AI";}else{AI.provider=null;AI.label="";}return;}
  if(onThisComputer()&&(ask||wantsLocalAI()))try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),1800);
    const r=await fetch(OLLAMA+"/api/tags",{signal:ctl.signal});clearTimeout(t);
    if(r.ok){const j=await r.json();AI.models=(j.models||[]).map(m=>m.name).filter(n=>!/embed|bge|minilm|e5-/i.test(n));const m=pickLocalModel(AI.models);
      if(m){AI.provider="ollama";AI.model=m;AI.label=m.replace(/:.*/,"").replace(/^llama3\.1$/,"Llama 3.1")+" on this laptop";return;}}}catch(e){}
  try{const s=window.claude&&window.claude.use?await window.claude.use("sample"):null;if(s){AI.provider="claude";AI.sample=s;AI.label="Claude";return;}}catch(e){}
  AI.provider=null;AI.label="";}
const toMessages=input=>typeof input==="string"?[{role:"user",content:input}]:input.map(m=>({role:m.role,content:String(m.content)}));
async function ollamaChat(input,opts){const json=!!opts.json,onText=typeof opts.onText==="function"?opts.onText:null;
  const body={model:AI.model,messages:toMessages(input),stream:!!onText,options:{temperature:json?0:0.4,num_ctx:8192}};if(json)body.format="json";
  let r;try{r=await fetch(OLLAMA+"/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:opts.signal});}
  catch(e){throw {code:"upstream_error",message:"Local model unreachable"};}
  if(!r.ok)throw {code:"upstream_error",message:"Local model error "+r.status};
  if(!onText){const j=await r.json();const text=(j.message&&j.message.content)||"";if(!text.trim())throw {code:"empty_completion",message:"No text"};return {text,truncated:false};}
  const rd=r.body.getReader(),dec=new TextDecoder();let buf="",text="";
  for(;;){const {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
    while((i=buf.indexOf("\n"))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line)continue;let j;try{j=JSON.parse(line);}catch(e){continue;}
      const d=(j.message&&j.message.content)||"";if(d){text+=d;try{onText({text,delta:d});}catch(e){}}}}
  if(!text.trim())throw {code:"empty_completion",message:"No text"};return {text,truncated:false};}
function parseLooseJSON(t){try{return JSON.parse(t);}catch(e){}const m=/```(?:json)?\s*([\s\S]*?)```/.exec(t);if(m){try{return JSON.parse(m[1]);}catch(e){}}
  const a=t.search(/[\[{]/),b=Math.max(t.lastIndexOf("}"),t.lastIndexOf("]"));if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1));}catch(e){}}throw {code:"invalid_json",message:"Reply was not JSON",text:t};}
/* One function with the same shape the pages already use: fn(input, opts) -> {text}; fn.json(input, opts) -> value */
/* Bring your own key: each person's own API key, from the provider they choose, kept only in their own browser.
   Calls go straight from this page to that provider; the course server never sees or stores the key.
   All six providers below allow direct browser calls (CORS checked 2026-11-28). */
const GEM="https://generativelanguage.googleapis.com/v1beta";
const PROVIDERS={
  gemini:{name:"Google Gemini",short:"Gemini",kind:"gemini",keyUrl:"https://aistudio.google.com/apikey",site:"Google AI Studio",cost:"Free tier, no credit card.",
    prefer:[/^gemini-[\d.]+-flash-lite$/,/^gemini-[\d.]+-flash$/,/flash-lite/,/flash/]},
  openai:{name:"OpenAI (ChatGPT models)",short:"OpenAI",kind:"openai",base:"https://api.openai.com/v1",keyUrl:"https://platform.openai.com/api-keys",site:"the OpenAI platform",cost:"Pay as you go. A ChatGPT Plus plan does not include API use.",
    keep:/^(gpt-|o\d|chatgpt-)/,drop:/(audio|realtime|tts|transcribe|image|search|embedding|instruct|moderation|dall-e|whisper|codex|computer-use)/,prefer:[/^gpt-[\d.]+-mini$/,/mini$/,/mini/,/^gpt-/]},
  anthropic:{name:"Anthropic (Claude)",short:"Claude",kind:"anthropic",base:"https://api.anthropic.com/v1",keyUrl:"https://platform.claude.com/settings/keys",site:"the Claude Console",cost:"Pay as you go. A Claude Pro plan does not include API use.",
    keep:/^claude-/,prefer:[/haiku/,/sonnet/]},
  openrouter:{name:"OpenRouter (many models, some free)",short:"OpenRouter",kind:"openai",base:"https://openrouter.ai/api/v1",keyUrl:"https://openrouter.ai/keys",site:"OpenRouter",cost:"Models marked :free cost nothing; others use your credits.",
    drop:/(image|audio|tts|embedding)/,prefer:[/llama.*:free$/,/gemma.*:free$/,/:free$/]},
  groq:{name:"Groq (fast open models)",short:"Groq",kind:"openai",base:"https://api.groq.com/openai/v1",keyUrl:"https://console.groq.com/keys",site:"GroqCloud",cost:"Free tier, no credit card.",
    drop:/(whisper|guard|tts|playai|orpheus|distil|prompt-guard)/,prefer:[/llama-3\.3-70b/,/llama.*instant/,/llama/]},
  xai:{name:"xAI (Grok)",short:"Grok",kind:"openai",base:"https://api.x.ai/v1",keyUrl:"https://console.x.ai",site:"the xAI Console",cost:"Pay as you go, with occasional free credits.",
    keep:/^grok/,drop:/(image|imagine|vision)/,prefer:[/mini.*fast|fast.*mini/,/mini/,/fast/,/^grok/]},
  custom:{name:"Custom (OpenAI-compatible)",short:"Custom AI",kind:"openai",cost:"Use an endpoint you trust. It must accept browser requests."}};
/* Google AI Studio keys start with AIza; the newer "auth" keys (the default there since 28 May 2026) start with AQ.
   Both go in the x-goog-api-key header. */
/* A pasted key usually says where it came from. Order matters: sk-ant and sk-or before plain sk-. */
function guessProvider(k){k=String(k||"").trim();if(/^(AIza|AQ\.)/.test(k))return "gemini";if(/^sk-ant-/.test(k))return "anthropic";if(/^sk-or-/.test(k))return "openrouter";
  if(/^gsk_/.test(k))return "groq";if(/^xai-/.test(k))return "xai";if(/^sk-/.test(k))return "openai";return "";}
/* Where requests go, in words a person can check. */
function aiDestination(){const p=AI.vendor||getProvider();let host="";try{host=new URL(p==="gemini"?GEM:providerBase(p)).host;}catch(e){}return PROVIDERS[p].short+(host?" ("+host+")":"");}
const uidPart=()=>((window.CAI_BOOT&&window.CAI_BOOT.user&&window.CAI_BOOT.user.id)||"demo");
const provSlot=()=>"cai-ai-provider:"+uidPart();
function getProvider(){try{const p=localStorage.getItem(provSlot());return PROVIDERS[p]?p:"gemini";}catch(e){return "gemini";}}
function setProvider(p){try{if(PROVIDERS[p])localStorage.setItem(provSlot(),p);}catch(e){}}
const endpointSlot=()=>"cai-ai-endpoint:"+uidPart();
function getEndpoint(){try{return localStorage.getItem(endpointSlot())||"";}catch(e){return "";}}
function setEndpoint(base){if(base)localStorage.setItem(endpointSlot(),base);else localStorage.removeItem(endpointSlot());}
function cleanEndpoint(value){
  let url;
  try{url=new URL(value);}catch(e){throw {message:"Enter a complete API base URL, including https://."};}
  const loopback=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  if(!(url.protocol==="https:"||url.protocol==="http:"&&loopback)||url.username||url.password||url.search||url.hash)
    throw {message:"Use an HTTPS API base URL, or HTTP on localhost. Leave out credentials, query strings and fragments."};
  if(/\/(chat\/completions|models)\/?$/.test(url.pathname))
    throw {message:"Enter the API base URL, without /models or /chat/completions."};
  return url.href.replace(/\/+$/,"");
}
const providerBase=p=>p==="custom"?getEndpoint():PROVIDERS[p].base;
function cleanModel(p,value){
  const model=value.trim();
  if(model.length>512||/[\u0000-\u001f\u007f]/.test(model))throw {message:"Enter a valid model ID."};
  return p==="gemini"?model.replace(/^models\//,""):model;
}
/* Gemini keeps its original slot names so keys saved before this change still work. */
const keySlot=p=>{p=p||getProvider();return (p==="gemini"?"cai-gemini-key:":"cai-"+p+"-key:")+uidPart();};
const modelSlot=p=>{p=p||getProvider();return (p==="gemini"?"cai-gemini-model:":"cai-"+p+"-model:")+uidPart();};
function getKey(p){try{return sessionStorage.getItem(keySlot(p))||localStorage.getItem(keySlot(p))||"";}catch(e){return "";}}
function keyRemembered(p){try{return !!localStorage.getItem(keySlot(p));}catch(e){return false;}}
function setKey(k,remember,p){try{sessionStorage.removeItem(keySlot(p));localStorage.removeItem(keySlot(p));if(k)(remember?localStorage:sessionStorage).setItem(keySlot(p),k);}catch(e){}}
function getModelPref(p){try{return localStorage.getItem(modelSlot(p))||"";}catch(e){return "";}}
function setModelPref(m,p){try{if(m)localStorage.setItem(modelSlot(p),m);else localStorage.removeItem(modelSlot(p));}catch(e){}}
function aiError(p,status,j){const P=PROVIDERS[p]||{short:"The AI"};const e=j&&j.error;const msg=(typeof e==="string"?e:(e&&e.message))||(j&&j.message)||"";
  if(status===429&&p!=="gemini"&&/insufficient_quota|billing|credit/i.test(JSON.stringify(j||"")))return {code:"no_credit",message:P.short+" says this account has no credit left. Add credit there, or pick a free option such as Gemini or Groq."};
  if(status===429)return {code:"rate_limited",message:p==="gemini"?"You've hit a Gemini limit. Wait a minute and try again. If it still fails, your daily limit is used up. It resets at midnight Pacific time.":"You've hit "+P.short+"'s rate limit. Wait a minute and try again."};
  if(/ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(JSON.stringify(j||"")))return {code:"bad_key",message:"Google didn't accept this key. This can happen with its newer keys, which start with AQ. Copy the whole key again, or make a new one in Google AI Studio. If it still fails, try another provider. You don't need a key to finish the course."};
  if(status===401||status===403||(status===400&&/api[ _-]?key/i.test(msg)))return {code:"bad_key",message:P.short+" didn't accept that key. Check it on the Account page."};
  if(status===402||/credit|balance|billing|quota/i.test(msg))return {code:"no_credit",message:P.short+" says this account has no credit left. Add credit there, or pick a free option such as Gemini, Groq or an OpenRouter :free model."};
  if(status===404||/model/i.test(msg)&&status===400)return {code:"bad_model",message:P.short+" couldn't use that model. Pick another one on the Account page."};
  return {code:"upstream_error",message:msg||(P.short+" error "+status)};}
function authHeaders(p,key){if(p==="gemini")return {"x-goog-api-key":key};
  if(p==="anthropic")return {"x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"};
  return key?{authorization:"Bearer "+key}:{};}
async function listModels(p,key,base=providerBase(p)){
  const P=PROVIDERS[p],models=new Set(),cursors=new Set();
  const url=new URL(p==="gemini"?GEM+"/models":base+"/models");
  if(p==="gemini")url.searchParams.set("pageSize","200");
  if(p==="anthropic")url.searchParams.set("limit","100");
  for(;;){
    let r;try{r=await fetch(url,{headers:authHeaders(p,key),credentials:"omit",redirect:"error",signal:AbortSignal.timeout(10000)});}
    catch(e){throw {code:"upstream_error",message:"Couldn't load models from "+P.short+". You can enter a model ID directly."};}
    const j=await r.json().catch(()=>({}));if(!r.ok)throw aiError(p,r.status,j);
    if(p==="gemini"){
      for(const m of j.models||[])if(m.name&&m.supportedGenerationMethods?.includes("generateContent"))models.add(cleanModel(p,m.name));
    }else{
      for(const m of j.data||[])if(m.id&&(!m.architecture?.output_modalities||m.architecture.output_modalities.includes("text")))models.add(m.id);
    }
    const cursor=p==="gemini"?j.nextPageToken:p==="anthropic"&&j.has_more?j.last_id:null;
    if(!cursor||cursors.has(cursor))break;
    cursors.add(cursor);
    url.searchParams.set(p==="gemini"?"pageToken":"after_id",cursor);
  }
  return [...models].sort((a,b)=>(p==="openrouter"?/:free$/.test(b)-/:free$/.test(a):0)||a.localeCompare(b));
}
function pickModel(p,names){const P=PROVIDERS[p];
  const suggested=names.filter(n=>(!P.keep||P.keep.test(n))&&(!P.drop||!P.drop.test(n))&&(p!=="gemini"||!/(image|tts|live|audio|embedding)/.test(n)));
  if(suggested.length)names=suggested;
  // newest version first, so a retired model is never the default when a newer one is listed
  const ver=n=>{const m=/(\d+(?:\.\d+)?)/.exec(n);return m?parseFloat(m[1]):0;};const byNew=[...names].sort((a,b)=>ver(b)-ver(a));
  for(const re of P.prefer||[]){const m=byNew.find(n=>re.test(n)&&!/(preview|exp|beta)/.test(n))||byNew.find(n=>re.test(n));if(m)return m;}return names[0]||null;}
/* Older code paths call these Gemini names. */
const geminiModels=key=>listModels("gemini",key);
function splitSystem(msgs){const sys=msgs.filter(m=>m.role==="system").map(m=>m.content).join("\n\n");const rest=[];
  msgs.filter(m=>m.role!=="system").forEach(m=>{const role=m.role==="assistant"?"assistant":"user";const last=rest[rest.length-1];if(last&&last.role===role)last.content+="\n\n"+m.content;else rest.push({role,content:m.content});});
  if(!rest.length||rest[0].role!=="user")rest.unshift({role:"user",content:"(start)"});return {sys,rest};}
async function postJSON(p,url,key,body,signal){const P=PROVIDERS[p];let r;
  try{r=await fetch(url,{method:"POST",headers:Object.assign({"content-type":"application/json"},authHeaders(p,key)),body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000),credentials:"omit",redirect:"error"});}
  catch(e){if(e&&e.name==="AbortError")throw e;throw {code:"upstream_error",message:"Couldn't reach "+P.short+". Check your connection."};}
  const j=await r.json().catch(()=>({}));return {r,j};}
async function byokChat(input,opts,connection){
  opts=opts||{};const p=connection?.provider||AI.vendor||getProvider(),P=PROVIDERS[p];
  const {key,model,base}=connection||{key:getKey(p),model:AI.model,base:providerBase(p)};
  if(!key&&p!=="custom")throw {code:"no_key",message:"Add your AI key on the Account page."};
  const msgs=toMessages(input),temp=opts.json?0:0.4;let text="",truncated=false,blocked=false;
  if(P.kind==="gemini"){const {sys,rest}=splitSystem(msgs);
    const body={contents:rest.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}))};
    if(sys)body.systemInstruction={parts:[{text:sys}]};
    body.generationConfig={temperature:temp};
    if(opts.json)body.generationConfig.responseMimeType="application/json";
    const {r,j}=await postJSON(p,`${GEM}/models/${encodeURIComponent(model)}:generateContent`,key,body,opts.signal);if(!r.ok)throw aiError(p,r.status,j);
    const c=j.candidates&&j.candidates[0];text=((c&&c.content&&c.content.parts)||[]).map(x=>x.text||"").join("");truncated=!!(c&&c.finishReason==="MAX_TOKENS");blocked=!!(j.promptFeedback&&j.promptFeedback.blockReason);}
  else if(P.kind==="anthropic"){const {sys,rest}=splitSystem(msgs);const body={model,max_tokens:16000,messages:rest};/* no temperature: newer Claude models refuse it */
    if(opts.json)body.system=(sys?sys+"\n\n":"")+"Reply with JSON only, no other text.";else if(sys)body.system=sys;
    const {r,j}=await postJSON(p,P.base+"/messages",key,body,opts.signal);if(!r.ok)throw aiError(p,r.status,j);
    text=(j.content||[]).filter(b=>b.type==="text").map(b=>b.text).join("");truncated=j.stop_reason==="max_tokens";blocked=j.stop_reason==="refusal";}
  else{/* OpenAI-style: OpenAI, OpenRouter, Groq, xAI */
    const body={model,messages:msgs.map(m=>({role:m.role==="assistant"?"assistant":m.role==="system"?"system":"user",content:m.content})),temperature:temp};
    if(opts.json){body.messages.push({role:"user",content:"Reply with valid JSON only."});body.response_format={type:"json_object"};}
    let {r,j}=await postJSON(p,base+"/chat/completions",key,body,opts.signal);
    /* Some models (reasoning models, some open models) refuse temperature or JSON mode. Retry once without them. */
    if(!r.ok&&[400,422].includes(r.status)&&/temperature|response_format|json/i.test(JSON.stringify(j))){delete body.temperature;delete body.response_format;({r,j}=await postJSON(p,base+"/chat/completions",key,body,opts.signal));}
    if(!r.ok)throw aiError(p,r.status,j);
    const c=j.choices&&j.choices[0];text=(c&&c.message&&c.message.content)||"";truncated=!!(c&&c.finish_reason==="length");blocked=!!(c&&c.finish_reason==="content_filter");}
  if(typeof text!=="string"||!text.trim())throw {code:"empty_completion",message:blocked?P.short+" declined this request.":P.short+" sent an empty reply."};
  if(typeof opts.onText==="function"){try{opts.onText({text,delta:text});}catch(e){}}
  return {text,truncated};}
/* Re-check which AI to use, e.g. after someone adds or removes their key. */
async function reconnectAI(){await detectAI();sampleOK=!!AI.provider;
  if((AI.provider==="byok"||AI.provider==="server"||AI.provider==="ollama")){const shim=makeAI();window.claude={use:async n=>n==="sample"?shim:null};}
  else if(window.CAI_BOOT)window.claude={use:async()=>null};
  /* The open reading pane and lab pick up the new key without a reload. */
  document.querySelectorAll("iframe").forEach(f=>{try{const w=f.contentWindow;if(w&&typeof w.initAI==="function")w.initAI();}catch(e){}});
  if(ST.persona)render();return AI;}

/* The course's own AI, by named task: the server holds the rules for each task and this page sends only its fields.
   A request without a task is refused here. If the course AI is off or over a limit, the tools switch to what they
   show without AI. Classes from before AI settings existed use the older open route (serverChat). */
let courseDown=false;
async function aiTask(task,fields,opts){opts=opts||{};let r;
  try{r=await fetch("/api/c/ai/task",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({task,fields}),signal:opts.signal});}
  catch(e){if(e&&e.name==="AbortError")throw e;throw {code:"upstream_error",message:"AI unreachable"};}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw {code:j.error||(r.status===503?"no_ai":"upstream_error"),message:j.message||"The course AI didn't answer."};
  if(j.help){SAFETY.showHelp(document);throw {code:"help",message:j.text};}return j;}
async function courseChat(input,opts){opts=opts||{};
  if(!opts.task)throw {code:"no_task",message:"The course AI doesn't do this."};
  try{const j=await aiTask(opts.task,opts.fields||{},opts),text=j.json!=null?JSON.stringify(j.json):String(j.text||"");
    if(opts.json)return j.json!=null?j.json:parseLooseJSON(text);if(!text.trim())throw {code:"empty_completion",message:"No text"};
    if(typeof opts.onText==="function")try{opts.onText({text,delta:text});}catch(e){}return {text,truncated:false};
  }catch(e){if(e&&COURSE_OFF.includes(e.code)){courseDown=true;setTimeout(reconnectAI,0);}throw e;}}
/* off, over the day's limit, or not set up: the tools show their no-AI version until the page is opened again.
   Busy or slow: only this request falls back. */
const COURSE_OFF=["no_ai","ai_off","ai_budget","ai_limit"];
/* Classroom server: the model and its key stay on the server; this page only sends the messages. */
async function serverChat(input,opts){opts=opts||{};let r;
  try{r=await fetch("/api/c/ai",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({messages:toMessages(input),json:!!opts.json}),signal:opts.signal});}
  catch(e){throw {code:"upstream_error",message:"AI unreachable"};}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw {code:j.error||"upstream_error",message:j.message||"AI error"};
  const text=String(j.text||"");if(typeof opts.onText==="function"&&text){try{opts.onText({text,delta:text});}catch(e){}}
  if(opts.json)return j.json!=null?j.json:parseLooseJSON(text);if(!text.trim())throw {code:"empty_completion",message:"No text"};return {text,truncated:false};}
/* Every AI reply shown in the Studio goes through here, so em dashes never reach the page.
   JSON replies (grading evidence) are left exactly as the model quoted them. */
const noDash=t=>String(t).replace(/\s*\u2014\s*/g,", ");
function makeAI(){const f=makeAIRaw();if(!f)return f;
  const g=async(input,opts)=>{helpCheck(opts);const o=forThis(opts);const on=o.onText;if(typeof on==="function")o.onText=x=>on(Object.assign({},x,{text:noDash(x.text||""),delta:noDash(x.delta||"")}));
    const r=await f(input,o);if(r&&typeof r.text==="string")r.text=noDash(r.text);return r;};
  g.json=async(input,opts)=>{helpCheck(opts);return f.json(input,forThis(opts));};return g;}
/* Text that may mean someone is in danger is never sent to an AI, whichever one answers: the course AI, your own key or
   local AI (core/safety.js). The tools ask helpFirst() with everything the student typed, before anything is logged,
   counted or cleared. helpCheck() catches any request that didn't. */
function helpFirst(text){if(!SAFETY.needsHelp(text))return false;SAFETY.showHelp(document);return true;}
function helpCheck(opts){const mine=Object.values((opts&&opts.fields)||{}).flatMap(v=>Array.isArray(v)?v.filter(x=>x&&x.who==="me").map(x=>x.t):typeof v==="string"?[v]:[]);
  if(mine.some(t=>SAFETY.needsHelp(t))){SAFETY.showHelp(document);throw {code:"help",message:SAFETY.HELP_TEXT};}}
/* task and fields are for the course's own AI. No other connection gets them. */
function forThis(o){o=Object.assign({},o||{});if(AI.provider!=="server"){delete o.task;delete o.fields;}return o;}
function makeAIRaw(){if(AI.provider==="claude")return AI.sample;
  if(AI.provider==="byok"){const f=(input,opts)=>byokChat(input,Object.assign({},opts||{},{json:false}));f.json=async(input,opts)=>parseLooseJSON((await byokChat(input,Object.assign({},opts||{},{json:true,onText:null}))).text);return f;}
  if(AI.provider==="server"){const ask=aiSource()==="usf"?courseChat:serverChat;const f=(input,opts)=>ask(input,Object.assign({},opts||{},{json:false}));f.json=(input,opts)=>ask(input,Object.assign({},opts||{},{json:true,onText:null}));return f;}if(AI.provider!=="ollama")return null;
  const f=(input,opts)=>ollamaChat(input,opts||{});f.json=async(input,opts)=>{const r=await ollamaChat(input,Object.assign({},opts||{},{json:true,onText:null}));return parseLooseJSON(r.text);};return f;}
const aiReady=detectAI().then(()=>{
  /* Let the embedded lab and companion use the same model: give them a window.claude-shaped hook when only the local model is present. */
  if((AI.provider==="ollama"||AI.provider==="server"||AI.provider==="byok")&&!(window.claude&&window.claude.use)){const shim=makeAI();window.claude={use:async n=>n==="sample"?shim:null};}
  return AI;});
