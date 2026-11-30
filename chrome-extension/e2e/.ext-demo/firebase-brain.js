var ft=()=>{};var mt=function(t){let e=[],n=0;for(let s=0;s<t.length;s++){let i=t.charCodeAt(s);i<128?e[n++]=i:i<2048?(e[n++]=i>>6|192,e[n++]=i&63|128):(i&64512)===55296&&s+1<t.length&&(t.charCodeAt(s+1)&64512)===56320?(i=65536+((i&1023)<<10)+(t.charCodeAt(++s)&1023),e[n++]=i>>18|240,e[n++]=i>>12&63|128,e[n++]=i>>6&63|128,e[n++]=i&63|128):(e[n++]=i>>12|224,e[n++]=i>>6&63|128,e[n++]=i&63|128)}return e},vn=function(t){let e=[],n=0,s=0;for(;n<t.length;){let i=t[n++];if(i<128)e[s++]=String.fromCharCode(i);else if(i>191&&i<224){let r=t[n++];e[s++]=String.fromCharCode((i&31)<<6|r&63)}else if(i>239&&i<365){let r=t[n++],o=t[n++],a=t[n++],c=((i&7)<<18|(r&63)<<12|(o&63)<<6|a&63)-65536;e[s++]=String.fromCharCode(55296+(c>>10)),e[s++]=String.fromCharCode(56320+(c&1023))}else{let r=t[n++],o=t[n++];e[s++]=String.fromCharCode((i&15)<<12|(r&63)<<6|o&63)}}return e.join("")},X={byteToCharMap_:null,charToByteMap_:null,byteToCharMapWebSafe_:null,charToByteMapWebSafe_:null,ENCODED_VALS_BASE:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",get ENCODED_VALS(){return this.ENCODED_VALS_BASE+"+/="},get ENCODED_VALS_WEBSAFE(){return this.ENCODED_VALS_BASE+"-_."},HAS_NATIVE_SUPPORT:typeof atob=="function",encodeByteArray(t,e){if(!Array.isArray(t))throw Error("encodeByteArray takes an array as a parameter");this.init_();let n=e?this.byteToCharMapWebSafe_:this.byteToCharMap_,s=[];for(let i=0;i<t.length;i+=3){let r=t[i],o=i+1<t.length,a=o?t[i+1]:0,c=i+2<t.length,l=c?t[i+2]:0,h=r>>2,f=(r&3)<<4|a>>4,g=(a&15)<<2|l>>6,J=l&63;c||(J=64,o||(g=64)),s.push(n[h],n[f],n[g],n[J])}return s.join("")},encodeString(t,e){return this.HAS_NATIVE_SUPPORT&&!e?btoa(t):this.encodeByteArray(mt(t),e)},decodeString(t,e){return this.HAS_NATIVE_SUPPORT&&!e?atob(t):vn(this.decodeStringToByteArray(t,e))},decodeStringToByteArray(t,e){this.init_();let n=e?this.charToByteMapWebSafe_:this.charToByteMap_,s=[];for(let i=0;i<t.length;){let r=n[t.charAt(i++)],a=i<t.length?n[t.charAt(i)]:0;++i;let l=i<t.length?n[t.charAt(i)]:64;++i;let f=i<t.length?n[t.charAt(i)]:64;if(++i,r==null||a==null||l==null||f==null)throw new ye;let g=r<<2|a>>4;if(s.push(g),l!==64){let J=a<<4&240|l>>2;if(s.push(J),f!==64){let kn=l<<6&192|f;s.push(kn)}}}return s},init_(){if(!this.byteToCharMap_){this.byteToCharMap_={},this.charToByteMap_={},this.byteToCharMapWebSafe_={},this.charToByteMapWebSafe_={};for(let t=0;t<this.ENCODED_VALS.length;t++)this.byteToCharMap_[t]=this.ENCODED_VALS.charAt(t),this.charToByteMap_[this.byteToCharMap_[t]]=t,this.byteToCharMapWebSafe_[t]=this.ENCODED_VALS_WEBSAFE.charAt(t),this.charToByteMapWebSafe_[this.byteToCharMapWebSafe_[t]]=t,t>=this.ENCODED_VALS_BASE.length&&(this.charToByteMap_[this.ENCODED_VALS_WEBSAFE.charAt(t)]=t,this.charToByteMapWebSafe_[this.ENCODED_VALS.charAt(t)]=t)}}},ye=class extends Error{constructor(){super(...arguments),this.name="DecodeBase64StringError"}},Dn=function(t){let e=mt(t);return X.encodeByteArray(e,!0)},we=function(t){return Dn(t).replace(/\./g,"")},q=function(t){try{return X.decodeString(t,!0)}catch(e){console.error("base64Decode failed: ",e)}return null};function D(t){return Et(void 0,t)}function Et(t,e){if(!(e instanceof Object))return e;switch(e.constructor){case Date:let n=e;return new Date(n.getTime());case Object:t===void 0&&(t={});break;case Array:t=[];break;default:return e}for(let n in e)!e.hasOwnProperty(n)||!Nn(n)||(t[n]=Et(t[n],e[n]));return t}function Nn(t){return t!=="__proto__"}function V(){if(typeof self<"u")return self;if(typeof window<"u")return window;if(typeof global<"u")return global;throw new Error("Unable to locate global object.")}var Pn=()=>V().__FIREBASE_DEFAULTS__,Ln=()=>{if(typeof process>"u"||typeof process.env>"u")return;let t=process.env.__FIREBASE_DEFAULTS__;if(t)return JSON.parse(t)},xn=()=>{if(typeof document>"u")return;let t;try{t=document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/)}catch{return}let e=t&&q(t[1]);return e&&JSON.parse(e)},Mn=()=>{try{return ft()||Pn()||Ln()||xn()}catch(t){console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${t}`);return}};var _e=()=>Mn()?.config;var S=class{constructor(){this.reject=()=>{},this.resolve=()=>{},this.promise=new Promise((e,n)=>{this.resolve=e,this.reject=n})}wrapCallback(e){return(n,s)=>{n?this.reject(n):this.resolve(s),typeof e=="function"&&(this.promise.catch(()=>{}),e.length===1?e(n):e(n,s))}}};function W(){try{return typeof indexedDB=="object"}catch{return!1}}function bt(){return new Promise((t,e)=>{try{let n=!0,s="validate-browser-context-for-indexeddb-analytics-module",i=self.indexedDB.open(s);i.onsuccess=()=>{i.result.close(),n||self.indexedDB.deleteDatabase(s),t(!0)},i.onupgradeneeded=()=>{n=!1},i.onerror=()=>{e(i.error?.message||"")}}catch(n){e(n)}})}var $n="FirebaseError",I=class t extends Error{constructor(e,n,s){super(n),this.code=e,this.customData=s,this.name=$n,Object.setPrototypeOf(this,t.prototype),Error.captureStackTrace&&Error.captureStackTrace(this,M.prototype.create)}},M=class{constructor(e,n,s){this.service=e,this.serviceName=n,this.errors=s}create(e,...n){let s=n[0]||{},i=`${this.service}/${e}`,r=this.errors[e],o=r?Fn(r,s):"Error",a=`${this.serviceName}: ${o} (${i}).`;return new I(i,a,s)}};function Fn(t,e){try{let n=0,s="";for(;n<t.length;){let i=t.indexOf("{$",n);if(i===-1){s+=t.substring(n);break}let r=t.indexOf("}",i+2);if(r===-1){s+=t.substring(n);break}let o=t.substring(i+2,r),a=e[o];s+=t.substring(n,i)+(a!=null?String(a):`<${o}?>`),n=r+1}return s}catch{return t}}function pt(t){return JSON.parse(t)}var Un=function(t){let e={},n={},s={},i="";try{let r=t.split(".");e=pt(q(r[0])||""),n=pt(q(r[1])||""),i=r[2],s=n.d||{},delete n.d}catch{}return{header:e,claims:n,data:s,signature:i}};var yt=function(t){let e=Un(t).claims;return typeof e=="object"&&e.hasOwnProperty("iat")?e.iat:null};function Q(t,e){if(t===e)return!0;let n=Object.keys(t),s=Object.keys(e);for(let i of n){if(!s.includes(i))return!1;let r=t[i],o=e[i];if(gt(r)&&gt(o)){if(!Q(r,o))return!1}else if(r!==o)return!1}for(let i of s)if(!n.includes(i))return!1;return!0}function gt(t){return t!==null&&typeof t=="object"}var Bn=1e3,Hn=2,Gn=14400*1e3,Vn=.5;function wt(t,e=Bn,n=Hn){let s=e*Math.pow(n,t),i=Math.round(Vn*s*(Math.random()-.5)*2);return Math.min(Gn,s+i)}function Z(t){return t&&t._delegate?t._delegate:t}var _=class{constructor(e,n,s){this.name=e,this.instanceFactory=n,this.type=s,this.multipleInstances=!1,this.serviceProps={},this.instantiationMode="LAZY",this.onInstanceCreated=null}setInstantiationMode(e){return this.instantiationMode=e,this}setMultipleInstances(e){return this.multipleInstances=e,this}setServiceProps(e){return this.serviceProps=e,this}setInstanceCreatedCallback(e){return this.onInstanceCreated=e,this}};var $="[DEFAULT]";var Se=class{constructor(e,n){this.name=e,this.container=n,this.component=null,this.instances=new Map,this.instancesDeferred=new Map,this.instancesOptions=new Map,this.onInitCallbacks=new Map}get(e){let n=this.normalizeInstanceIdentifier(e);if(!this.instancesDeferred.has(n)){let s=new S;if(this.instancesDeferred.set(n,s),this.isInitialized(n)||this.shouldAutoInitialize())try{let i=this.getOrInitializeService({instanceIdentifier:n});i&&s.resolve(i)}catch{}}return this.instancesDeferred.get(n).promise}getImmediate(e){let n=this.normalizeInstanceIdentifier(e?.identifier),s=e?.optional??!1;if(this.isInitialized(n)||this.shouldAutoInitialize())try{return this.getOrInitializeService({instanceIdentifier:n})}catch(i){if(s)return null;throw i}else{if(s)return null;throw Error(`Service ${this.name} is not available`)}}getComponent(){return this.component}setComponent(e){if(e.name!==this.name)throw Error(`Mismatching Component ${e.name} for Provider ${this.name}.`);if(this.component)throw Error(`Component for ${this.name} has already been provided`);if(this.component=e,!!this.shouldAutoInitialize()){if(jn(e))try{this.getOrInitializeService({instanceIdentifier:$})}catch{}for(let[n,s]of this.instancesDeferred.entries()){let i=this.normalizeInstanceIdentifier(n);try{let r=this.getOrInitializeService({instanceIdentifier:i});s.resolve(r)}catch{}}}}clearInstance(e=$){this.instancesDeferred.delete(e),this.instancesOptions.delete(e),this.instances.delete(e)}async delete(){let e=Array.from(this.instances.values());await Promise.all([...e.filter(n=>"INTERNAL"in n).map(n=>n.INTERNAL.delete()),...e.filter(n=>"_delete"in n).map(n=>n._delete())])}isComponentSet(){return this.component!=null}isInitialized(e=$){return this.instances.has(e)}getOptions(e=$){return this.instancesOptions.get(e)||{}}initialize(e={}){let{options:n={}}=e,s=this.normalizeInstanceIdentifier(e.instanceIdentifier);if(this.isInitialized(s))throw Error(`${this.name}(${s}) has already been initialized`);if(!this.isComponentSet())throw Error(`Component ${this.name} has not been registered yet`);let i=this.getOrInitializeService({instanceIdentifier:s,options:n});for(let[r,o]of this.instancesDeferred.entries()){let a=this.normalizeInstanceIdentifier(r);s===a&&o.resolve(i)}return i}onInit(e,n){let s=this.normalizeInstanceIdentifier(n),i=this.onInitCallbacks.get(s)??new Set;i.add(e),this.onInitCallbacks.set(s,i);let r=this.instances.get(s);return r&&e(r,s),()=>{i.delete(e)}}invokeOnInitCallbacks(e,n){let s=this.onInitCallbacks.get(n);if(s)for(let i of s)try{i(e,n)}catch{}}getOrInitializeService({instanceIdentifier:e,options:n={}}){let s=this.instances.get(e);if(!s&&this.component&&(s=this.component.instanceFactory(this.container,{instanceIdentifier:Wn(e),options:n}),this.instances.set(e,s),this.instancesOptions.set(e,n),this.invokeOnInitCallbacks(s,e),this.component.onInstanceCreated))try{this.component.onInstanceCreated(this.container,e,s)}catch{}return s||null}normalizeInstanceIdentifier(e=$){return this.component?this.component.multipleInstances?e:$:e}shouldAutoInitialize(){return!!this.component&&this.component.instantiationMode!=="EXPLICIT"}};function Wn(t){return t===$?void 0:t}function jn(t){return t.instantiationMode==="EAGER"}var ee=class{constructor(e){this.name=e,this.providers=new Map}addComponent(e){let n=this.getProvider(e.name);if(n.isComponentSet())throw new Error(`Component ${e.name} has already been registered with ${this.name}`);n.setComponent(e)}addOrOverwriteComponent(e){this.getProvider(e.name).isComponentSet()&&this.providers.delete(e.name),this.addComponent(e)}getProvider(e){if(this.providers.has(e))return this.providers.get(e);let n=new Se(e,this);return this.providers.set(e,n),n}getProviders(){return Array.from(this.providers.values())}};var Kn=[],p;(function(t){t[t.DEBUG=0]="DEBUG",t[t.VERBOSE=1]="VERBOSE",t[t.INFO=2]="INFO",t[t.WARN=3]="WARN",t[t.ERROR=4]="ERROR",t[t.SILENT=5]="SILENT"})(p||(p={}));var zn={debug:p.DEBUG,verbose:p.VERBOSE,info:p.INFO,warn:p.WARN,error:p.ERROR,silent:p.SILENT},Yn=p.INFO,Jn={[p.DEBUG]:"log",[p.VERBOSE]:"log",[p.INFO]:"info",[p.WARN]:"warn",[p.ERROR]:"error"},qn=(t,e,...n)=>{if(e<t.logLevel)return;let s=new Date().toISOString(),i=Jn[e];if(i)console[i](`[${s}]  ${t.name}:`,...n);else throw new Error(`Attempted to log a message with an invalid logType (value: ${e})`)},N=class{constructor(e){this.name=e,this._logLevel=Yn,this._logHandler=qn,this._userLogHandler=null,Kn.push(this)}get logLevel(){return this._logLevel}set logLevel(e){if(!(e in p))throw new TypeError(`Invalid value "${e}" assigned to \`logLevel\``);this._logLevel=e}setLogLevel(e){this._logLevel=typeof e=="string"?zn[e]:e}get logHandler(){return this._logHandler}set logHandler(e){if(typeof e!="function")throw new TypeError("Value assigned to `logHandler` must be a function");this._logHandler=e}get userLogHandler(){return this._userLogHandler}set userLogHandler(e){this._userLogHandler=e}debug(...e){this._userLogHandler&&this._userLogHandler(this,p.DEBUG,...e),this._logHandler(this,p.DEBUG,...e)}log(...e){this._userLogHandler&&this._userLogHandler(this,p.VERBOSE,...e),this._logHandler(this,p.VERBOSE,...e)}info(...e){this._userLogHandler&&this._userLogHandler(this,p.INFO,...e),this._logHandler(this,p.INFO,...e)}warn(...e){this._userLogHandler&&this._userLogHandler(this,p.WARN,...e),this._logHandler(this,p.WARN,...e)}error(...e){this._userLogHandler&&this._userLogHandler(this,p.ERROR,...e),this._logHandler(this,p.ERROR,...e)}};var Xn=(t,e)=>e.some(n=>t instanceof n),_t,St;function Qn(){return _t||(_t=[IDBDatabase,IDBObjectStore,IDBIndex,IDBCursor,IDBTransaction])}function Zn(){return St||(St=[IDBCursor.prototype.advance,IDBCursor.prototype.continue,IDBCursor.prototype.continuePrimaryKey])}var At=new WeakMap,Te=new WeakMap,Tt=new WeakMap,Ae=new WeakMap,Ie=new WeakMap;function es(t){let e=new Promise((n,s)=>{let i=()=>{t.removeEventListener("success",r),t.removeEventListener("error",o)},r=()=>{n(A(t.result)),i()},o=()=>{s(t.error),i()};t.addEventListener("success",r),t.addEventListener("error",o)});return e.then(n=>{n instanceof IDBCursor&&At.set(n,t)}).catch(()=>{}),Ie.set(e,t),e}function ts(t){if(Te.has(t))return;let e=new Promise((n,s)=>{let i=()=>{t.removeEventListener("complete",r),t.removeEventListener("error",o),t.removeEventListener("abort",o)},r=()=>{n(),i()},o=()=>{s(t.error||new DOMException("AbortError","AbortError")),i()};t.addEventListener("complete",r),t.addEventListener("error",o),t.addEventListener("abort",o)});Te.set(t,e)}var Ce={get(t,e,n){if(t instanceof IDBTransaction){if(e==="done")return Te.get(t);if(e==="objectStoreNames")return t.objectStoreNames||Tt.get(t);if(e==="store")return n.objectStoreNames[1]?void 0:n.objectStore(n.objectStoreNames[0])}return A(t[e])},set(t,e,n){return t[e]=n,!0},has(t,e){return t instanceof IDBTransaction&&(e==="done"||e==="store")?!0:e in t}};function Ct(t){Ce=t(Ce)}function ns(t){return t===IDBDatabase.prototype.transaction&&!("objectStoreNames"in IDBTransaction.prototype)?function(e,...n){let s=t.call(te(this),e,...n);return Tt.set(s,e.sort?e.sort():[e]),A(s)}:Zn().includes(t)?function(...e){return t.apply(te(this),e),A(At.get(this))}:function(...e){return A(t.apply(te(this),e))}}function ss(t){return typeof t=="function"?ns(t):(t instanceof IDBTransaction&&ts(t),Xn(t,Qn())?new Proxy(t,Ce):t)}function A(t){if(t instanceof IDBRequest)return es(t);if(Ae.has(t))return Ae.get(t);let e=ss(t);return e!==t&&(Ae.set(t,e),Ie.set(e,t)),e}var te=t=>Ie.get(t);function Ot(t,e,{blocked:n,upgrade:s,blocking:i,terminated:r}={}){let o=indexedDB.open(t,e),a=A(o);return s&&o.addEventListener("upgradeneeded",c=>{s(A(o.result),c.oldVersion,c.newVersion,A(o.transaction),c)}),n&&o.addEventListener("blocked",c=>n(c.oldVersion,c.newVersion,c)),a.then(c=>{r&&c.addEventListener("close",()=>r()),i&&c.addEventListener("versionchange",l=>i(l.oldVersion,l.newVersion,l))}).catch(()=>{}),a}var is=["get","getKey","getAll","getAllKeys","count"],rs=["put","add","delete","clear"],Oe=new Map;function It(t,e){if(!(t instanceof IDBDatabase&&!(e in t)&&typeof e=="string"))return;if(Oe.get(e))return Oe.get(e);let n=e.replace(/FromIndex$/,""),s=e!==n,i=rs.includes(n);if(!(n in(s?IDBIndex:IDBObjectStore).prototype)||!(i||is.includes(n)))return;let r=async function(o,...a){let c=this.transaction(o,i?"readwrite":"readonly"),l=c.store;return s&&(l=l.index(a.shift())),(await Promise.all([l[n](...a),i&&c.done]))[0]};return Oe.set(e,r),r}Ct(t=>({...t,get:(e,n,s)=>It(e,n)||t.get(e,n,s),has:(e,n)=>!!It(e,n)||t.has(e,n)}));var ke=class{constructor(e){this.container=e}getPlatformInfoString(){return this.container.getProviders().map(n=>{if(os(n)){let s=n.getImmediate();return`${s.library}/${s.version}`}else return null}).filter(n=>n).join(" ")}};function os(t){return t.getComponent()?.type==="VERSION"}var ve="@firebase/app",Rt="0.16.5";var R=new N("@firebase/app"),as="@firebase/app-compat",cs="@firebase/analytics-compat",ls="@firebase/analytics",us="@firebase/app-check-compat",ds="@firebase/app-check",hs="@firebase/auth",fs="@firebase/auth-compat",ps="@firebase/crashlytics",gs="@firebase/database",ms="@firebase/data-connect",Es="@firebase/database-compat",bs="@firebase/functions",ys="@firebase/functions-compat",ws="@firebase/installations",_s="@firebase/installations-compat",Ss="@firebase/messaging",As="@firebase/messaging-compat",Ts="@firebase/performance",Cs="@firebase/performance-compat",Is="@firebase/remote-config",Os="@firebase/remote-config-compat",Rs="@firebase/storage",ks="@firebase/storage-compat",vs="@firebase/firestore",Ds="@firebase/ai",Ns="@firebase/firestore-compat",Ps="firebase";var De="[DEFAULT]",Ls={[ve]:"fire-core",[as]:"fire-core-compat",[ls]:"fire-analytics",[cs]:"fire-analytics-compat",[ds]:"fire-app-check",[us]:"fire-app-check-compat",[hs]:"fire-auth",[fs]:"fire-auth-compat",[ps]:"fire-cls",[gs]:"fire-rtdb",[ms]:"fire-data-connect",[Es]:"fire-rtdb-compat",[bs]:"fire-fn",[ys]:"fire-fn-compat",[ws]:"fire-iid",[_s]:"fire-iid-compat",[Ss]:"fire-fcm",[As]:"fire-fcm-compat",[Ts]:"fire-perf",[Cs]:"fire-perf-compat",[Is]:"fire-rc",[Os]:"fire-rc-compat",[Rs]:"fire-gcs",[ks]:"fire-gcs-compat",[vs]:"fire-fst",[Ns]:"fire-fst-compat",[Ds]:"fire-vertex","fire-js":"fire-js",[Ps]:"fire-js-all"};var ne=new Map,xs=new Map,Ne=new Map;function kt(t,e){try{t.container.addComponent(e)}catch(n){R.debug(`Component ${e.name} failed to register with FirebaseApp ${t.name}`,n)}}function P(t){let e=t.name;if(Ne.has(e))return R.debug(`There were multiple attempts to register component ${e}.`),!1;Ne.set(e,t);for(let n of ne.values())kt(n,t);for(let n of xs.values())kt(n,t);return!0}function K(t,e){let n=t.container.getProvider("heartbeat").getImmediate({optional:!0});return n&&n.triggerHeartbeat(),t.container.getProvider(e)}function Pt(t){return t==null?!1:t.settings!==void 0}var Ms={"no-app":"No Firebase App '{$appName}' has been created - call initializeApp() first","bad-app-name":"Illegal App name: '{$appName}'","duplicate-app":"Firebase App named '{$appName}' already exists with different {$mismatchedParam}. Existing: '{$oldValue}'. New: '{$newValue}'.","app-deleted":"Firebase App named '{$appName}' already deleted","server-app-deleted":"Firebase Server App has been deleted","no-options":"Need to provide options, when not being deployed to hosting via source.","invalid-app-argument":"firebase.{$appName}() takes either no argument or a Firebase App instance.","invalid-log-argument":"First argument to `onLog` must be null or a function.","idb-open":"Error thrown when opening IndexedDB. Original error: {$originalErrorMessage}.","idb-get":"Error thrown when reading from IndexedDB. Original error: {$originalErrorMessage}.","idb-set":"Error thrown when writing to IndexedDB. Original error: {$originalErrorMessage}.","idb-delete":"Error thrown when deleting from IndexedDB. Original error: {$originalErrorMessage}.","finalization-registry-not-supported":"FirebaseServerApp deleteOnDeref field defined but the JS runtime does not support FinalizationRegistry.","invalid-server-app-environment":"FirebaseServerApp is not for use in browser environments."},O=new M("app","Firebase",Ms);var Pe=class{constructor(e,n,s){this._isDeleted=!1,this._options={...e},this._config={...n},this._name=n.name,this._automaticDataCollectionEnabled=n.automaticDataCollectionEnabled,this._container=s,this.container.addComponent(new _("app",()=>this,"PUBLIC"))}get automaticDataCollectionEnabled(){return this.checkDestroyed(),this._automaticDataCollectionEnabled}set automaticDataCollectionEnabled(e){this.checkDestroyed(),this._automaticDataCollectionEnabled=e}get name(){return this.checkDestroyed(),this._name}get options(){return this.checkDestroyed(),this._options}get config(){return this.checkDestroyed(),this._config}get container(){return this._container}get isDeleted(){return this._isDeleted}set isDeleted(e){this._isDeleted=e}checkDestroyed(){if(this.isDeleted)throw O.create("app-deleted",{appName:this._name})}};function Me(t,e={}){let n=t;typeof e!="object"&&(e={name:e});let s={name:De,automaticDataCollectionEnabled:!0,...e},i=s.name;if(typeof i!="string"||!i)throw O.create("bad-app-name",{appName:String(i)});if(n||(n=_e()),!n)throw O.create("no-options");let r=ne.get(i);if(r)if(Q(n,r.options)){if(Q(s,r.config))return r;throw O.create("duplicate-app",{appName:i,mismatchedParam:"config",oldValue:JSON.stringify(r.config),newValue:JSON.stringify(s)})}else throw O.create("duplicate-app",{appName:i,mismatchedParam:"options",oldValue:JSON.stringify(r.options),newValue:JSON.stringify(n)});let o=new ee(i);for(let c of Ne.values())o.addComponent(c);let a=new Pe(n,s,o);return ne.set(i,a),a}function se(t=De){let e=ne.get(t);if(!e&&t===De&&_e())return Me();if(!e)throw O.create("no-app",{appName:t});return e}function T(t,e,n){let s=Ls[t]??t;n&&(s+=`-${n}`);let i=s.match(/\s|\//),r=e.match(/\s|\//);if(i||r){let o=[`Unable to register library "${s}" with version "${e}":`];i&&o.push(`library name "${s}" contains illegal characters (whitespace or "/")`),i&&r&&o.push("and"),r&&o.push(`version name "${e}" contains illegal characters (whitespace or "/")`),R.warn(o.join(" "));return}P(new _(`${s}-version`,()=>({library:s,version:e}),"VERSION"))}var $s="firebase-heartbeat-database",Fs=1,j="firebase-heartbeat-store",Re=null;function Lt(){return Re||(Re=Ot($s,Fs,{upgrade:(t,e)=>{switch(e){case 0:try{t.createObjectStore(j)}catch(n){console.warn(n)}}}}).catch(t=>{throw O.create("idb-open",{originalErrorMessage:t.message})})),Re}async function Us(t){try{let n=(await Lt()).transaction(j),s=await n.objectStore(j).get(xt(t));return await n.done,s}catch(e){if(e instanceof I)R.warn(e.message);else{let n=O.create("idb-get",{originalErrorMessage:e?.message});R.warn(n.message)}}}async function vt(t,e){try{let s=(await Lt()).transaction(j,"readwrite");await s.objectStore(j).put(e,xt(t)),await s.done}catch(n){if(n instanceof I)R.warn(n.message);else{let s=O.create("idb-set",{originalErrorMessage:n?.message});R.warn(s.message)}}}function xt(t){return`${t.name}!${t.options.appId}`}var Bs=1024,Hs=30,Le=class{constructor(e){this.container=e,this._heartbeatsCache=null;let n=this.container.getProvider("app").getImmediate();this._storage=new xe(n),this._heartbeatsCachePromise=this._storage.read().then(s=>(this._heartbeatsCache=s,s))}async triggerHeartbeat(){try{let n=this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(),s=Dt();if(this._heartbeatsCache?.heartbeats==null&&(this._heartbeatsCache=await this._heartbeatsCachePromise,this._heartbeatsCache?.heartbeats==null)||this._heartbeatsCache.lastSentHeartbeatDate===s||this._heartbeatsCache.heartbeats.some(i=>i.date===s))return;if(this._heartbeatsCache.heartbeats.push({date:s,agent:n}),this._heartbeatsCache.heartbeats.length>Hs){let i=Vs(this._heartbeatsCache.heartbeats);this._heartbeatsCache.heartbeats.splice(i,1)}return this._storage.overwrite(this._heartbeatsCache)}catch(e){R.warn(e)}}async getHeartbeatsHeader(){try{if(this._heartbeatsCache===null&&await this._heartbeatsCachePromise,this._heartbeatsCache?.heartbeats==null||this._heartbeatsCache.heartbeats.length===0)return"";let e=Dt(),{heartbeatsToSend:n,unsentEntries:s}=Gs(this._heartbeatsCache.heartbeats),i=we(JSON.stringify({version:2,heartbeats:n}));return this._heartbeatsCache.lastSentHeartbeatDate=e,s.length>0?(this._heartbeatsCache.heartbeats=s,await this._storage.overwrite(this._heartbeatsCache)):(this._heartbeatsCache.heartbeats=[],this._storage.overwrite(this._heartbeatsCache)),i}catch(e){return R.warn(e),""}}};function Dt(){return new Date().toISOString().substring(0,10)}function Gs(t,e=Bs){let n=[],s=t.slice();for(let i of t){let r=n.find(o=>o.agent===i.agent);if(r){if(r.dates.push(i.date),Nt(n)>e){r.dates.pop();break}}else if(n.push({agent:i.agent,dates:[i.date]}),Nt(n)>e){n.pop();break}s=s.slice(1)}return{heartbeatsToSend:n,unsentEntries:s}}var xe=class{constructor(e){this.app=e,this._canUseIndexedDBPromise=this.runIndexedDBEnvironmentCheck()}async runIndexedDBEnvironmentCheck(){return W()?bt().then(()=>!0).catch(()=>!1):!1}async read(){if(await this._canUseIndexedDBPromise){let n=await Us(this.app);return n?.heartbeats?n:{heartbeats:[]}}else return{heartbeats:[]}}async overwrite(e){if(await this._canUseIndexedDBPromise){let s=await this.read();return vt(this.app,{lastSentHeartbeatDate:e.lastSentHeartbeatDate??s.lastSentHeartbeatDate,heartbeats:e.heartbeats})}else return}async add(e){if(await this._canUseIndexedDBPromise){let s=await this.read();return vt(this.app,{lastSentHeartbeatDate:e.lastSentHeartbeatDate??s.lastSentHeartbeatDate,heartbeats:[...s.heartbeats,...e.heartbeats]})}else return}};function Nt(t){return we(JSON.stringify({version:2,heartbeats:t})).length}function Vs(t){if(t.length===0)return-1;let e=0,n=t[0].date;for(let s=1;s<t.length;s++)t[s].date<n&&(n=t[s].date,e=s);return e}function Ws(t){P(new _("platform-logger",e=>new ke(e),"PRIVATE")),P(new _("heartbeat",e=>new Le(e),"PRIVATE")),T(ve,Rt,t),T(ve,Rt,"esm2020"),T("fire-js","")}Ws("");var js="firebase",Ks="13.2.0";T(js,Ks,"app");var Ue=new Map,Ht={activated:!1,tokenObservers:[]},zs={initialized:!1,enabled:!1};function m(t){return Ue.get(t)||{...Ht}}function Ys(t,e){return Ue.set(t,e),Ue.get(t)}function ce(){return zs}var Gt="https://content-firebaseappcheck.googleapis.com/v1",Js="exchangeRecaptchaV3Token";var qs="exchangeDebugToken",Mt={RETRIAL_MIN_WAIT:30*1e3,RETRIAL_MAX_WAIT:960*1e3},Xs=1440*60*1e3;var Be=class{constructor(e,n,s,i,r){if(this.operation=e,this.retryPolicy=n,this.getWaitDuration=s,this.lowerBound=i,this.upperBound=r,this.pending=null,this.nextErrorWaitInterval=i,i>r)throw new Error("Proactive refresh lower bound greater than upper bound!")}start(){this.nextErrorWaitInterval=this.lowerBound,this.process(!0).catch(()=>{})}stop(){this.pending&&(this.pending.reject("cancelled"),this.pending=null)}isRunning(){return!!this.pending}async process(e){this.stop();try{this.pending=new S,this.pending.promise.catch(n=>{}),await Qs(this.getNextRun(e)),this.pending.resolve(),await this.pending.promise,this.pending=new S,this.pending.promise.catch(n=>{}),await this.operation(),this.pending.resolve(),await this.pending.promise,this.process(!0).catch(()=>{})}catch(n){this.retryPolicy(n)?this.process(!1).catch(()=>{}):this.stop()}}getNextRun(e){if(e)return this.nextErrorWaitInterval=this.lowerBound,this.getWaitDuration();{let n=this.nextErrorWaitInterval;return this.nextErrorWaitInterval*=2,this.nextErrorWaitInterval>this.upperBound&&(this.nextErrorWaitInterval=this.upperBound),n}}};function Qs(t){return new Promise(e=>{setTimeout(e,t)})}var Zs={"already-initialized":"You have already called initializeAppCheck() for FirebaseApp {$appName} with different options. To avoid this error, call initializeAppCheck() with the same options as when it was originally called. This will return the already initialized instance.","use-before-activation":"App Check is being used before initializeAppCheck() is called for FirebaseApp {$appName}. Call initializeAppCheck() before instantiating other Firebase services.","fetch-network-error":"Fetch failed to connect to a network. Check Internet connection. Original error: {$originalErrorMessage}.","fetch-parse-error":"Fetch client could not parse response. Original error: {$originalErrorMessage}.","fetch-status-error":"Fetch server returned an HTTP error status. HTTP status: {$httpStatus}.","storage-open":"Error thrown when opening storage. Original error: {$originalErrorMessage}.","storage-get":"Error thrown when reading from storage. Original error: {$originalErrorMessage}.","storage-set":"Error thrown when writing to storage. Original error: {$originalErrorMessage}.","recaptcha-error":"ReCAPTCHA error.","initial-throttle":"{$httpStatus} error. Attempts allowed again after {$time}",throttled:"Requests throttled due to previous {$httpStatus} error. Attempts allowed again after {$time}"},w=new M("appCheck","AppCheck",Zs);function $t(t=!1){return t?self.grecaptcha?.enterprise:self.grecaptcha}function Ve(t){if(!m(t).activated)throw w.create("use-before-activation",{appName:t.name})}function Vt(t){let e=Math.round(t/1e3),n=Math.floor(e/(3600*24)),s=Math.floor((e-n*3600*24)/3600),i=Math.floor((e-n*3600*24-s*3600)/60),r=e-n*3600*24-s*3600-i*60,o="";return n&&(o+=ie(n)+"d:"),s&&(o+=ie(s)+"h:"),o+=ie(i)+"m:"+ie(r)+"s",o}function ie(t){return t===0?"00":t>=10?t.toString():"0"+t}async function We({url:t,body:e},n){let s={"Content-Type":"application/json"},i=n.getImmediate({optional:!0});if(i){let f=await i.getHeartbeatsHeader();f&&(s["X-Firebase-Client"]=f)}let r={method:"POST",body:JSON.stringify(e),headers:s},o;try{o=await fetch(t,r)}catch(f){throw w.create("fetch-network-error",{originalErrorMessage:f?.message})}if(o.status!==200)throw w.create("fetch-status-error",{httpStatus:o.status});let a;try{a=await o.json()}catch(f){throw w.create("fetch-parse-error",{originalErrorMessage:f?.message})}let c=a.ttl.match(/^([\d.]+)(s)$/);if(!c||!c[2]||isNaN(Number(c[1])))throw w.create("fetch-parse-error",{originalErrorMessage:`ttl field (timeToLive) is not in standard Protobuf Duration format: ${a.ttl}`});let l=Number(c[1])*1e3,h=Date.now();return{token:a.token,expireTimeMillis:h+l,issuedAtTimeMillis:h}}function ei(t,e){let{projectId:n,appId:s,apiKey:i}=t.options;return{url:`${Gt}/projects/${n}/apps/${s}:${Js}?key=${i}`,body:{recaptcha_v3_token:e}}}function Wt(t,e){let{projectId:n,appId:s,apiKey:i}=t.options;return{url:`${Gt}/projects/${n}/apps/${s}:${qs}?key=${i}`,body:{debug_token:e}}}var ti="firebase-app-check-database",ni=1,z="firebase-app-check-store",jt="debug-token",re=null;function Kt(){return re||(re=new Promise((t,e)=>{try{let n=indexedDB.open(ti,ni);n.onsuccess=s=>{t(s.target.result)},n.onerror=s=>{e(w.create("storage-open",{originalErrorMessage:s.target.error?.message}))},n.onupgradeneeded=s=>{let i=s.target.result;s.oldVersion===0&&i.createObjectStore(z,{keyPath:"compositeKey"})}}catch(n){e(w.create("storage-open",{originalErrorMessage:n?.message}))}}),re)}function si(t){return Yt(Jt(t))}function ii(t,e){return zt(Jt(t),e)}function ri(t){return zt(jt,t)}function oi(){return Yt(jt)}async function zt(t,e){let s=(await Kt()).transaction(z,"readwrite"),r=s.objectStore(z).put({compositeKey:t,value:e});return new Promise((o,a)=>{r.onsuccess=c=>{o()},s.onerror=c=>{a(w.create("storage-set",{originalErrorMessage:c.target.error?.message}))}})}async function Yt(t){let n=(await Kt()).transaction(z,"readonly"),i=n.objectStore(z).get(t);return new Promise((r,o)=>{i.onsuccess=a=>{let c=a.target.result;r(c?c.value:void 0)},n.onerror=a=>{o(w.create("storage-get",{originalErrorMessage:a.target.error?.message}))}})}function Jt(t){return`${t.options.appId}-${t.name}`}var L=new N("@firebase/app-check");async function ai(t){if(W()){let e;try{e=await si(t)}catch(n){L.warn(`Failed to read token from IndexedDB. Error: ${n}`)}return e}}function $e(t,e){return W()?ii(t,e).catch(n=>{L.warn(`Failed to write token to IndexedDB. Error: ${n}`)}):Promise.resolve()}async function ci(t){let e;try{e=await oi()}catch{}if(e)return e;{let n=crypto.randomUUID(),s=`To use this token for app debugging, register it with your project.

Firebase App Check debug token: ${n}

`,i=t?.options.appId,r=t?.options.projectId;return r&&i?s+=`You can do so in the Firebase Console:
https://console.firebase.google.com/project/${r}/appcheck/apps?selectedAppId=${i}

Or using the Firebase CLI:
firebase appcheck:debugtokens:create ${n} --project ${r} --app ${i}

`:s+=`You will need to add it to your app's App Check settings in the Firebase Console for it to work.

`,s+=`Note: To keep your project secure, please revoke and delete this token using the
Firebase Console or the CLI (\`firebase appcheck:debugtokens:delete\`) when you finish debugging.

Warning: This debug token is a secret and should not be shared or uploaded to source code.

Debug Token Guide: https://firebase.google.com/docs/app-check/web/debug-provider
Firebase CLI install instructions: https://firebase.google.com/docs/cli
`,console.log(s),ri(n).catch(o=>L.warn(`Failed to persist debug token to IndexedDB. Error: ${o}`)),n}}function je(){return ce().enabled}async function Ke(){let t=ce();if(t.enabled&&t.token)return t.token.promise;throw Error(`
            Can't get debug token in production mode.
        `)}function li(t){let e=V(),n=ce();if(n.initialized=!0,typeof e.FIREBASE_APPCHECK_DEBUG_TOKEN!="string"&&e.FIREBASE_APPCHECK_DEBUG_TOKEN!==!0)return;n.enabled=!0;let s=new S;n.token=s,typeof e.FIREBASE_APPCHECK_DEBUG_TOKEN=="string"?s.resolve(e.FIREBASE_APPCHECK_DEBUG_TOKEN):s.resolve(ci(t))}var ui={error:"UNKNOWN_ERROR"};function di(t){return X.encodeString(JSON.stringify(t),!1)}async function He(t,e=!1,n=!1){let s=t.app;Ve(s);let i=m(s),r=i.token,o;if(r&&!B(r)&&(i.token=void 0,r=void 0),!r){let l=await i.cachedTokenPromise;l&&(B(l)?r=l:await $e(s,void 0))}if(!e&&r&&B(r))return{token:r.token};let a=!1;if(je())try{let l=await Ke();i.exchangeTokenPromise||(i.exchangeTokenPromise=We(Wt(s,l),t.heartbeatServiceProvider).finally(()=>{i.exchangeTokenPromise=void 0}),a=!0);let h=await i.exchangeTokenPromise;return await $e(s,h),i.token=h,{token:h.token}}catch(l){return l.code==="appCheck/throttled"||l.code==="appCheck/initial-throttle"?L.warn(l.message):n&&L.error(l),Fe(l)}try{i.exchangeTokenPromise||(i.exchangeTokenPromise=i.provider.getToken().finally(()=>{i.exchangeTokenPromise=void 0}),a=!0),r=await m(s).exchangeTokenPromise}catch(l){l.code==="appCheck/throttled"||l.code==="appCheck/initial-throttle"?L.warn(l.message):n&&L.error(l),o=l}let c;return r?o?B(r)?c={token:r.token,internalError:o}:c=Fe(o):(c={token:r.token},i.token=r,await $e(s,r)):c=Fe(o),a&&Qt(s,c),c}async function hi(t){let e=t.app;Ve(e);let{provider:n}=m(e);if(je()){let s=await Ke(),i=Wt(e,s);i.body.limited_use=!0;let{token:r}=await We(i,t.heartbeatServiceProvider);return{token:r}}else{let{token:s}=await n.getToken(!0);return{token:s}}}function qt(t,e,n,s){let{app:i}=t,r=m(i),o={next:n,error:s,type:e};if(r.tokenObservers=[...r.tokenObservers,o],r.token&&B(r.token)){let a=r.token;Promise.resolve().then(()=>{n({token:a.token}),Ft(t)}).catch(()=>{})}r.cachedTokenPromise.then(()=>Ft(t))}function Xt(t,e){let n=m(t),s=n.tokenObservers.filter(i=>i.next!==e);s.length===0&&n.tokenRefresher&&n.tokenRefresher.isRunning()&&n.tokenRefresher.stop(),n.tokenObservers=s}function Ft(t){let{app:e}=t,n=m(e),s=n.tokenRefresher;s||(s=fi(t),n.tokenRefresher=s),!s.isRunning()&&n.isTokenAutoRefreshEnabled&&s.start()}function fi(t){let{app:e}=t;return new Be(async()=>{let n=m(e),s;if(n.token?s=await He(t,!0):s=await He(t),s.error)throw s.error;if(s.internalError)throw s.internalError},()=>!0,()=>{let n=m(e);if(n.token){let s=n.token.issuedAtTimeMillis+(n.token.expireTimeMillis-n.token.issuedAtTimeMillis)*.5+3e5,i=n.token.expireTimeMillis-300*1e3;return s=Math.min(s,i),Math.max(0,s-Date.now())}else return 0},Mt.RETRIAL_MIN_WAIT,Mt.RETRIAL_MAX_WAIT)}function Qt(t,e){let n=m(t).tokenObservers;for(let s of n)try{s.type==="EXTERNAL"&&e.error!=null?s.error(e.error):s.next(e)}catch{}}function B(t){return t.expireTimeMillis-Date.now()>0}function Fe(t){return{token:di(ui),error:t}}var Ge=class{constructor(e,n){this.app=e,this.heartbeatServiceProvider=n}_delete(){let{tokenObservers:e}=m(this.app);for(let n of e)Xt(this.app,n.next);return Promise.resolve()}};function pi(t,e){return new Ge(t,e)}function gi(t){return{getToken:e=>He(t,e),getLimitedUseToken:()=>hi(t),addTokenListener:e=>qt(t,"INTERNAL",e),removeTokenListener:e=>Xt(t.app,e)}}var mi="@firebase/app-check",Ei="0.13.1";var bi="https://www.google.com/recaptcha/api.js";function yi(t,e){let n=new S,s=m(t);s.reCAPTCHAState={initialized:n};let i=wi(t),r=$t(!1);return r?Ut(t,e,r,i,n):Ai(()=>{let o=$t(!1);if(!o)throw new Error("no recaptcha");Ut(t,e,o,i,n)}),n.promise}function Ut(t,e,n,s,i){n.ready(()=>{Si(t,e,n,s),i.resolve(n)})}function wi(t){let e=`fire_app_check_${t.name}`,n=document.createElement("div");return n.id=e,n.style.display="none",document.body.appendChild(n),e}async function _i(t){Ve(t);let n=await m(t).reCAPTCHAState.initialized.promise;return new Promise((s,i)=>{let r=m(t).reCAPTCHAState;n.ready(()=>{s(n.execute(r.widgetId,{action:"fire_app_check"}))})})}function Si(t,e,n,s){let i=n.render(s,{sitekey:e,size:"invisible",callback:()=>{m(t).reCAPTCHAState.succeeded=!0},"error-callback":()=>{m(t).reCAPTCHAState.succeeded=!1}}),r=m(t);r.reCAPTCHAState={...r.reCAPTCHAState,widgetId:i}}function Ai(t){let e=document.createElement("script");e.src=bi,e.onload=t,document.head.appendChild(e)}var oe=class t{constructor(e){this._siteKey=e,this._throttleData=null}async getToken(e=!1){Ci(this._throttleData);let n=await _i(this._app).catch(i=>{throw w.create("recaptcha-error")});if(!m(this._app).reCAPTCHAState?.succeeded)throw w.create("recaptcha-error");let s;try{let i=ei(this._app,n);e&&(i.body.limited_use=!0),s=await We(i,this._heartbeatServiceProvider)}catch(i){throw i.code?.includes("fetch-status-error")?(this._throttleData=Ti(Number(i.customData?.httpStatus),this._throttleData),w.create("initial-throttle",{time:Vt(this._throttleData.allowRequestsAfter-Date.now()),httpStatus:this._throttleData.httpStatus})):i}return this._throttleData=null,s}initialize(e){this._app=e,this._heartbeatServiceProvider=K(e,"heartbeat"),yi(e,this._siteKey).catch(()=>{})}isEqual(e){return e instanceof t?this._siteKey===e._siteKey:!1}};var ae=class t{constructor(e){this._customProviderOptions=e}async getToken(){let e=await this._customProviderOptions.getToken(),n=yt(e.token),s=n!==null&&n<Date.now()&&n>0?n*1e3:Date.now();return{...e,issuedAtTimeMillis:s}}initialize(e){this._app=e}isEqual(e){return e instanceof t?this._customProviderOptions.getToken.toString()===e._customProviderOptions.getToken.toString():!1}};function Ti(t,e){if(t===404||t===403)return{backoffCount:1,allowRequestsAfter:Date.now()+Xs,httpStatus:t};{let n=e?e.backoffCount:0,s=wt(n,1e3,2);return{backoffCount:n+1,allowRequestsAfter:Date.now()+s,httpStatus:t}}}function Ci(t){if(t&&Date.now()-t.allowRequestsAfter<=0)throw w.create("throttled",{time:Vt(t.allowRequestsAfter-Date.now()),httpStatus:t.httpStatus})}function Zt(t=se(),e){t=Z(t);let n=K(t,"app-check");if(ce().initialized||li(t),je()&&Ke().then(i=>{console.log(`Firebase App Check debug token: ${i}`)}),n.isInitialized()){let i=n.getImmediate(),r=n.getOptions();if(r&&!!r.isTokenAutoRefreshEnabled==!!e.isTokenAutoRefreshEnabled&&r.provider?.isEqual(e.provider))return i;throw w.create("already-initialized",{appName:t.name})}let s=n.initialize({options:e});return Ii(t,e.provider,e.isTokenAutoRefreshEnabled),m(t).isTokenAutoRefreshEnabled&&qt(s,"INTERNAL",()=>{}),s}function Ii(t,e,n=!1){let s=Ys(t,{...Ht});s.activated=!0,s.provider=e,s.cachedTokenPromise=ai(t).then(i=>(i&&B(i)&&(s.token=i,Qt(t,{token:i.token})),i)),s.isTokenAutoRefreshEnabled=n&&t.automaticDataCollectionEnabled,!t.automaticDataCollectionEnabled&&n&&L.warn("`isTokenAutoRefreshEnabled` is true but `automaticDataCollectionEnabled` was set to false during `initializeApp()`. This blocks automatic token refresh."),s.provider.initialize(t)}var Oi="app-check",Bt="app-check-internal";function Ri(){P(new _(Oi,t=>{let e=t.getProvider("app").getImmediate(),n=t.getProvider("heartbeat");return pi(e,n)},"PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((t,e,n)=>{t.getProvider(Bt).initialize()})),P(new _(Bt,t=>{let e=t.getProvider("app-check").getImmediate();return gi(e)},"PUBLIC").setInstantiationMode("EXPLICIT")),T(mi,Ei)}Ri();var en="@firebase/ai",Xe="3.0.0";var H="AI",ki="global",vi="firebasevertexai.googleapis.com",ue="v1beta",tn=Xe,Di="gl-js",Ni="hybrid",Pi=180*1e3,Li="gemini-3.5-flash-lite";var d=class t extends I{constructor(e,n,s){let i=H,r=`${i}/${e}`,o=`${i}: ${n} (${r})`;super(e,o),this.code=e,this.customErrorData=s,Error.captureStackTrace&&Error.captureStackTrace(this,t),Object.setPrototypeOf(this,t.prototype),this.toString=()=>o}};var nn=["user","model","function","system"];var ln={HARM_SEVERITY_NEGLIGIBLE:"HARM_SEVERITY_NEGLIGIBLE",HARM_SEVERITY_LOW:"HARM_SEVERITY_LOW",HARM_SEVERITY_MEDIUM:"HARM_SEVERITY_MEDIUM",HARM_SEVERITY_HIGH:"HARM_SEVERITY_HIGH",HARM_SEVERITY_UNSUPPORTED:"HARM_SEVERITY_UNSUPPORTED"};var b={STOP:"STOP",MAX_TOKENS:"MAX_TOKENS",SAFETY:"SAFETY",RECITATION:"RECITATION",OTHER:"OTHER",BLOCKLIST:"BLOCKLIST",PROHIBITED_CONTENT:"PROHIBITED_CONTENT",SPII:"SPII",MALFORMED_FUNCTION_CALL:"MALFORMED_FUNCTION_CALL",IMAGE_SAFETY:"IMAGE_SAFETY",IMAGE_PROHIBITED_CONTENT:"IMAGE_PROHIBITED_CONTENT",IMAGE_OTHER:"IMAGE_OTHER",NO_IMAGE:"NO_IMAGE",IMAGE_RECITATION:"IMAGE_RECITATION",LANGUAGE:"LANGUAGE",UNEXPECTED_TOOL_CALL:"UNEXPECTED_TOOL_CALL",TOO_MANY_TOOL_CALLS:"TOO_MANY_TOOL_CALLS",MISSING_THOUGHT_SIGNATURE:"MISSING_THOUGHT_SIGNATURE",MALFORMED_RESPONSE:"MALFORMED_RESPONSE"};var y={PREFER_ON_DEVICE:"prefer_on_device",ONLY_ON_DEVICE:"only_on_device",ONLY_IN_CLOUD:"only_in_cloud",PREFER_IN_CLOUD:"prefer_in_cloud"},x={ON_DEVICE:"on_device",IN_CLOUD:"in_cloud"};var u={ERROR:"error",REQUEST_ERROR:"request-error",RESPONSE_ERROR:"response-error",FETCH_ERROR:"fetch-error",SESSION_CLOSED:"session-closed",INVALID_CONTENT:"invalid-content",API_NOT_ENABLED:"api-not-enabled",INVALID_SCHEMA:"invalid-schema",NO_API_KEY:"no-api-key",NO_APP_ID:"no-app-id",NO_MODEL:"no-model",NO_PROJECT_ID:"no-project-id",PARSE_FAILED:"parse-failed",UNSUPPORTED:"unsupported"};var v={AGENT_PLATFORM:"AGENT_PLATFORM",GOOGLE_AI:"GOOGLE_AI"};var de=class{constructor(e){this.backendType=e}},U=class extends de{constructor(){super(v.GOOGLE_AI)}_getModelPath(e,n){return`/${ue}/projects/${e}/${n}`}_getTemplatePath(e,n){return`/${ue}/projects/${e}/templates/${n}`}},he=class extends de{constructor(e){super(v.AGENT_PLATFORM),this.location=ki,e&&(this.location=e)}_getModelPath(e,n){return`/${ue}/projects/${e}/locations/${this.location}/${n}`}_getTemplatePath(e,n){return`/${ue}/projects/${e}/locations/${this.location}/templates/${n}`}};function xi(t){if(t instanceof U)return`${H}/googleai`;if(t instanceof he)return`${H}/agentplatform/${t.location}`;throw new d(u.ERROR,`Invalid backend: ${JSON.stringify(t.backendType)}`)}function Mi(t){let e=t.split("/");if(e[0]!==H)throw new d(u.ERROR,`Invalid instance identifier, unknown prefix '${e[0]}'`);switch(e[1]){case"agentplatform":let s=e[2];if(!s)throw new d(u.ERROR,`Invalid instance identifier, unknown location '${t}'`);return new he(s);case"googleai":return new U;default:throw new d(u.ERROR,`Invalid instance identifier string: '${t}'`)}}var E=new N("@firebase/ai"),k;(function(t){t.UNAVAILABLE="unavailable",t.DOWNLOADABLE="downloadable",t.DOWNLOADING="downloading",t.AVAILABLE="available"})(k||(k={}));var un={type:"text",languages:["en"]},ze=[un,{type:"image"}],Ye=[un],fe=class t{constructor(e,n,s){this.languageModelProvider=e,this.mode=n,this.downloadPromise=null,this.onDeviceParams={createOptions:{expectedInputs:ze,expectedOutputs:Ye}},s&&(this.onDeviceParams=s,this.onDeviceParams.createOptions?(this.onDeviceParams.createOptions.expectedInputs||(this.onDeviceParams.createOptions.expectedInputs=ze),this.onDeviceParams.createOptions.expectedOutputs||(this.onDeviceParams.createOptions.expectedOutputs=Ye)):this.onDeviceParams.createOptions={expectedInputs:ze,expectedOutputs:Ye})}async isAvailable(e){if(!this.mode)return E.debug("On-device inference unavailable because mode is undefined."),!1;if(this.mode===y.ONLY_IN_CLOUD)return E.debug('On-device inference unavailable because mode is "only_in_cloud".'),!1;let n=await this.languageModelProvider?.availability(this.onDeviceParams.createOptions);if(this.mode===y.ONLY_ON_DEVICE){if(n===k.UNAVAILABLE)throw new d(u.API_NOT_ENABLED,"Local LanguageModel API not available in this environment.");if(n===k.DOWNLOADABLE||n===k.DOWNLOADING){E.debug("Waiting for download of LanguageModel to complete.");try{await this.downloadPromise}catch(s){throw new d(u.ERROR,s.message)}return!0}return!0}return n!==k.AVAILABLE?(E.debug(`On-device inference unavailable because availability is "${n}".`),!1):t.isOnDeviceRequest(e)?!0:(E.debug("On-device inference unavailable because request is incompatible."),!1)}async generateContent(e){let n=await this.createSession(),s=await Promise.all(e.contents.map(t.toLanguageModelMessage)),i=await n.prompt(s,this.onDeviceParams.promptOptions);return t.toResponse(i)}async generateContentStream(e){let n=await this.createSession(),s=await Promise.all(e.contents.map(t.toLanguageModelMessage)),i=n.promptStreaming(s,this.onDeviceParams.promptOptions);return t.toStreamResponse(i)}async countTokens(e){throw new d(u.REQUEST_ERROR,"Count Tokens is not yet available for on-device model.")}static isOnDeviceRequest(e){if(e.contents.length===0)return E.debug("Empty prompt rejected for on-device inference."),!1;for(let n of e.contents){if(n.parts.some(s=>"functionResponse"in s))return E.debug("Content with a function response part rejected for on-device inference."),!1;for(let s of n.parts)if("inlineData"in s&&s.inlineData&&t.SUPPORTED_MIME_TYPES.indexOf(s.inlineData.mimeType)===-1)return E.debug(`Unsupported mime type "${s.inlineData.mimeType}" rejected for on-device inference.`),!1}return!0}async downloadIfAvailable(e){let n=await this.languageModelProvider?.availability(this.onDeviceParams.createOptions);return(n===k.DOWNLOADABLE||n===k.DOWNLOADING)&&this.download(e),n}download(e){if(this.downloadPromise)return;let n={...this.onDeviceParams.createOptions};n&&!n.monitor&&e&&(n.monitor=s=>{s.addEventListener("downloadprogress",i=>{e(i.loaded)})}),this.downloadPromise=this.languageModelProvider?.create(n).finally(()=>{this.downloadPromise=null})}static async toLanguageModelMessage(e){let n=await Promise.all(e.parts.map(t.toLanguageModelMessageContent));return{role:t.toLanguageModelMessageRole(e.role),content:n}}static async toLanguageModelMessageContent(e){if("text"in e&&typeof e.text=="string")return{type:"text",value:e.text};if("inlineData"in e&&e.inlineData){let s=await(await fetch(`data:${e.inlineData.mimeType};base64,${e.inlineData.data}`)).blob();return{type:"image",value:await createImageBitmap(s)}}throw new d(u.REQUEST_ERROR,"Processing of this Part type is not currently supported.")}static toLanguageModelMessageRole(e){return e==="model"?"assistant":"user"}async createSession(){if(!this.languageModelProvider)throw new d(u.UNSUPPORTED,"Chrome AI requested for unsupported browser version.");let e=await this.languageModelProvider.create(this.onDeviceParams.createOptions);return this.oldSession&&this.oldSession.destroy(),this.oldSession=e,e}static toResponse(e){return{json:async()=>({candidates:[{content:{parts:[{text:e}]}}]})}}static toStreamResponse(e){let n=new TextEncoder;return{body:e.pipeThrough(new TransformStream({transform(s,i){let r=JSON.stringify({candidates:[{content:{role:"model",parts:[{text:s}]}}]});i.enqueue(n.encode(`data: ${r}

`))}}))}}};fe.SUPPORTED_MIME_TYPES=["image/jpeg","image/png"];function $i(t,e,n){let i=(e||V()).LanguageModel;if(i&&t)return new fe(i,t,n)}var Qe=class{constructor(e,n,s,i,r){this.app=e,this.backend=n,this.chromeAdapterFactory=r;let o=i?.getImmediate({optional:!0}),a=s?.getImmediate({optional:!0});this.auth=a||null,this.appCheck=o||null}_delete(){return Promise.resolve()}set options(e){this._options=e}get options(){return this._options}};function Fi(t,{instanceIdentifier:e}){if(!e)throw new d(u.ERROR,"AIService instance identifier is undefined.");let n=Mi(e),s=t.getProvider("app").getImmediate(),i=t.getProvider("auth-internal"),r=t.getProvider("app-check-internal");return new Qe(s,n,i,r,$i)}function Ui(t){if(t.app?.options?.apiKey)if(t.app?.options?.projectId){if(!t.app?.options?.appId)throw new d(u.NO_APP_ID,'The "appId" field is empty in the local Firebase config. Firebase AI requires this field to contain a valid app ID.')}else throw new d(u.NO_PROJECT_ID,'The "projectId" field is empty in the local Firebase config. Firebase AI requires this field to contain a valid project ID.');else throw new d(u.NO_API_KEY,'The "apiKey" field is empty in the local Firebase config. Firebase AI requires this field to contain a valid API key.');let e={apiKey:t.app.options.apiKey,project:t.app.options.projectId,appId:t.app.options.appId,automaticDataCollectionEnabled:t.app.automaticDataCollectionEnabled,backend:t.backend};if(Pt(t.app)&&t.app.settings.appCheckToken){let n=t.app.settings.appCheckToken;e.getAppCheckToken=()=>Promise.resolve({token:n})}else t.appCheck&&(t.options?.useLimitedUseAppCheckTokens?e.getAppCheckToken=()=>t.appCheck.getLimitedUseToken():e.getAppCheckToken=()=>t.appCheck.getToken());return t.auth&&(e.getAuthToken=()=>t.auth.getToken()),e}var Ze=class t{constructor(e,n){this._apiSettings=Ui(e),this.model=t.normalizeModelName(n,this._apiSettings.backend.backendType)}static normalizeModelName(e,n){return n===v.GOOGLE_AI?t.normalizeGoogleAIModelName(e):t.normalizeVertexAIModelName(e)}static normalizeGoogleAIModelName(e){return`models/${e}`}static normalizeVertexAIModelName(e){let n;return e.includes("/")?e.startsWith("models/")?n=`publishers/google/${e}`:n=e:n=`publishers/google/models/${e}`,n}};var Bi="Timeout has expired.",Je="AbortError",et=class{constructor(e){this.params=e}toString(){let e=new URL(this.baseUrl);return e.pathname=this.pathname,e.search=this.queryParams.toString(),e.toString()}get pathname(){return this.params.templateId?`${this.params.apiSettings.backend._getTemplatePath(this.params.apiSettings.project,this.params.templateId)}:${this.params.task}`:`${this.params.apiSettings.backend._getModelPath(this.params.apiSettings.project,this.params.model)}:${this.params.task}`}get baseUrl(){return this.params.singleRequestOptions?.baseUrl??`https://${vi}`}get queryParams(){let e=new URLSearchParams;return this.params.stream&&e.set("alt","sse"),e}};function Hi(t){let e=[];return e.push(`${Di}/${tn}`),e.push(`fire/${tn}`),(t.params.apiSettings.inferenceMode===y.PREFER_ON_DEVICE||t.params.apiSettings.inferenceMode===y.PREFER_IN_CLOUD)&&e.push(Ni),e.join(" ")}async function Gi(t){let e=new Headers;if(e.append("Content-Type","application/json"),e.append("x-goog-api-client",Hi(t)),e.append("x-goog-api-key",t.params.apiSettings.apiKey),t.params.apiSettings.automaticDataCollectionEnabled&&e.append("X-Firebase-Appid",t.params.apiSettings.appId),t.params.apiSettings.getAppCheckToken){let n=await t.params.apiSettings.getAppCheckToken();n&&(e.append("X-Firebase-AppCheck",n.token),n.error&&E.warn(`Unable to obtain a valid App Check token: ${n.error.message}`))}if(t.params.apiSettings.getAuthToken){let n=await t.params.apiSettings.getAuthToken();n&&e.append("Authorization",`Firebase ${n.accessToken}`)}return e}async function it(t,e){let n=new et(t),s,i=t.singleRequestOptions?.signal,r=t.singleRequestOptions?.timeout!=null&&t.singleRequestOptions.timeout>=0?t.singleRequestOptions.timeout:Pi,o=new AbortController,a=setTimeout(()=>{o.abort(new DOMException(Bi,Je)),E.debug(`Aborting request to ${n} due to timeout (${r}ms)`)},r),c=AbortSignal.any(i?[i,o.signal]:[o.signal]);if(i&&i.aborted)throw clearTimeout(a),new DOMException(i.reason??"Aborted externally before fetch",Je);try{let l={method:"POST",headers:await Gi(n),signal:c,body:e};if(s=await fetch(n.toString(),l),!s.ok){let h="",f;try{let g=await s.json();h=g.error.message,g.error.details&&(h+=` ${JSON.stringify(g.error.details)}`,f=g.error.details)}catch{}throw s.status===403&&f&&f.some(g=>g.reason==="SERVICE_DISABLED")&&f.some(g=>g.links?.[0]?.description.includes("Google developers console API activation"))?new d(u.API_NOT_ENABLED,`The Firebase AI SDK requires the Firebase AI API ('firebasevertexai.googleapis.com') to be enabled in your Firebase project. Enable this API by visiting the Firebase Console at https://console.firebase.google.com/project/${n.params.apiSettings.project}/ailogic/ and clicking "Get started". If you enabled this API recently, wait a few minutes for the action to propagate to our systems and then retry.`,{status:s.status,statusText:s.statusText,errorDetails:f}):new d(u.FETCH_ERROR,`Error fetching from ${n}: [${s.status} ${s.statusText}] ${h}`,{status:s.status,statusText:s.statusText,errorDetails:f})}}catch(l){let h=l;throw l.code!==u.FETCH_ERROR&&l.code!==u.API_NOT_ENABLED&&l instanceof Error&&l.name!==Je&&(h=new d(u.ERROR,`Error fetching from ${n.toString()}: ${l.message}`),h.stack=l.stack),h}finally{clearTimeout(a)}return s}function le(t){if(t.candidates&&t.candidates.length>0){if(t.candidates.length>1&&E.warn(`This response had ${t.candidates.length} candidates. Returning text from the first candidate only. Access response.candidates directly to use the other candidates.`),hn(t.candidates[0]))throw new d(u.RESPONSE_ERROR,`Response error: ${F(t)}. Response body stored in error.response`,{response:t});return!0}else return!1}function C(t){return"type"in t&&t.type?t:t.text!==void 0?{...t,type:"text"}:t.inlineData!==void 0?{...t,type:"inlineData"}:t.functionCall!==void 0?{...t,type:"functionCall"}:t.functionResponse!==void 0?{...t,type:"functionResponse"}:t.fileData!==void 0?{...t,type:"fileData"}:t.executableCode!==void 0?{...t,type:"executableCode"}:t.codeExecutionResult!==void 0?{...t,type:"codeExecutionResult"}:t}function pe(t,e=x.IN_CLOUD){if(t.candidates&&!t.candidates[0].hasOwnProperty("index")&&(t.candidates[0].index=0),t.candidates)for(let s of t.candidates)s.content?.parts&&(s.content.parts=s.content.parts.map(C));let n=Vi(t);return n.inferenceSource=e,n}function Vi(t){return t.text=()=>{if(le(t))return sn(t,e=>!("thought"in e&&e.thought));if(t.promptFeedback)throw new d(u.RESPONSE_ERROR,`Text not available. ${F(t)}`,{response:t});return""},t.thoughtSummary=()=>{if(le(t)){let e=sn(t,n=>!!("thought"in n&&n.thought));return e===""?void 0:e}else if(t.promptFeedback)throw new d(u.RESPONSE_ERROR,`Thought summary not available. ${F(t)}`,{response:t})},t.inlineDataParts=()=>{if(le(t))return Wi(t);if(t.promptFeedback)throw new d(u.RESPONSE_ERROR,`Data not available. ${F(t)}`,{response:t})},t.functionCalls=()=>{if(le(t))return dn(t);if(t.promptFeedback)throw new d(u.RESPONSE_ERROR,`Function call not available. ${F(t)}`,{response:t})},t}function sn(t,e){let n=[];if(t.candidates?.[0].content?.parts)for(let s of t.candidates?.[0].content?.parts){let i=C(s);i.type==="text"&&e(i)&&n.push(i.text)}return n.length>0?n.join(""):""}function dn(t){if(!t)return;let e=[];if(t.candidates?.[0].content?.parts)for(let n of t.candidates?.[0].content?.parts){let s=C(n);s.type==="functionCall"&&e.push(s.functionCall)}if(e.length>0)return e}function Wi(t){let e=[];if(t.candidates?.[0].content?.parts)for(let n of t.candidates?.[0].content?.parts){let s=C(n);s.type==="inlineData"&&e.push(s)}if(e.length>0)return e}var ji=[b.RECITATION,b.SAFETY,b.BLOCKLIST,b.PROHIBITED_CONTENT,b.SPII,b.MALFORMED_FUNCTION_CALL,b.IMAGE_SAFETY,b.IMAGE_PROHIBITED_CONTENT,b.IMAGE_OTHER,b.NO_IMAGE,b.IMAGE_RECITATION,b.LANGUAGE,b.UNEXPECTED_TOOL_CALL,b.TOO_MANY_TOOL_CALLS,b.MISSING_THOUGHT_SIGNATURE,b.MALFORMED_RESPONSE];function hn(t){return!!t.finishReason&&ji.some(e=>e===t.finishReason)}function F(t){let e="";if((!t.candidates||t.candidates.length===0)&&t.promptFeedback)e+="Response was blocked",t.promptFeedback?.blockReason&&(e+=` due to ${t.promptFeedback.blockReason}`),t.promptFeedback?.blockReasonMessage&&(e+=`: ${t.promptFeedback.blockReasonMessage}`);else if(t.candidates?.[0]){let n=t.candidates[0];hn(n)&&(e+=`Candidate was blocked due to ${n.finishReason}`,n.finishMessage&&(e+=`: ${n.finishMessage}`))}return e}function rt(t){if(t!=null){if(typeof t=="string")return{role:"system",parts:[{type:"text",text:t}]};if(t.type==="text"||"text"in t&&typeof t.text=="string")return{role:"system",parts:[D(C(t))]};if(t.parts){let e=t.parts.map(n=>D(C(n)));return t.role?{...t,parts:e}:{role:"system",parts:e}}}}function Y(t){let e=[];if(typeof t=="string")e=[{type:"text",text:t}];else for(let n of t)typeof n=="string"?e.push({type:"text",text:n}):e.push(D(C(n)));return Ki(e)}function Ki(t){let e={role:"user",parts:[]},n=!1,s=!1;for(let i of t)i.type==="functionResponse"||"functionResponse"in i?s=!0:n=!0,e.parts.push(i);if(n&&s)throw new d(u.INVALID_CONTENT,"Within a single message, FunctionResponse cannot be mixed with other type of Part in the request for sending chat message.");if(!n&&!s)throw new d(u.INVALID_CONTENT,"No Content is provided for sending chat message.");return e}function qe(t){let e;if(t.contents){let n=t;e={...n,contents:n.contents.map(s=>({...s,parts:s.parts?s.parts.map(C):[]}))}}else e={contents:[Y(t)]};return t.systemInstruction&&(e.systemInstruction=rt(t.systemInstruction)),e}function zi(t){return t.parts&&Array.isArray(t.parts)?{...t,parts:t.parts.map(ot)}:t}function ot(t){let e;if("type"in t){let{type:n,...s}=t;e=s}else e=t;return e.functionResponse&&(e={...e,functionResponse:zi(e.functionResponse)}),e}function at(t){return t.parts?{...t,parts:t.parts.map(ot)}:t}function fn(t){return t==null||typeof t=="string"?t:"parts"in t&&Array.isArray(t.parts)?at(t):ot(t)}function pn(t){let e={...t};return e.contents&&(e.contents=e.contents.map(at)),e.systemInstruction&&(e.systemInstruction=fn(e.systemInstruction)),e}function Yi(t){let e={...t};return e.contents&&(e.contents=e.contents.map(at)),e.systemInstruction&&(e.systemInstruction=fn(e.systemInstruction)),e}function gn(t){if(t.safetySettings?.forEach(e=>{if(e.method)throw new d(u.UNSUPPORTED,"SafetySetting.method is not supported in the the Gemini Developer API. Please remove this property.")}),t.generationConfig?.topK){let e=Math.round(t.generationConfig.topK);e!==t.generationConfig.topK&&(E.warn("topK in GenerationConfig has been rounded to the nearest integer to match the format for requests to the Gemini Developer API."),t.generationConfig.topK=e)}return t}function ct(t){return{candidates:t.candidates?qi(t.candidates):void 0,prompt:t.promptFeedback?Xi(t.promptFeedback):void 0,usageMetadata:t.usageMetadata}}function Ji(t,e){return{generateContentRequest:{model:e,...t}}}function qi(t){let e=[],n;return e&&t.forEach(s=>{let i;if(s.citationMetadata&&(i={citations:s.citationMetadata.citationSources}),s.safetyRatings&&(n=s.safetyRatings.map(o=>({...o,severity:o.severity??ln.HARM_SEVERITY_UNSUPPORTED,probabilityScore:o.probabilityScore??0,severityScore:o.severityScore??0}))),s.content?.parts?.some(o=>"videoMetadata"in o&&o.videoMetadata))throw new d(u.UNSUPPORTED,"Part.videoMetadata is not supported in the Gemini Developer API. Please remove this property.");let r={index:s.index,content:s.content,finishReason:s.finishReason,finishMessage:s.finishMessage,safetyRatings:n,citationMetadata:i,groundingMetadata:s.groundingMetadata,urlContextMetadata:s.urlContextMetadata};e.push(r)}),e}function Xi(t){let e=[];return t.safetyRatings.forEach(s=>{e.push({category:s.category,probability:s.probability,severity:s.severity??ln.HARM_SEVERITY_UNSUPPORTED,probabilityScore:s.probabilityScore??0,severityScore:s.severityScore??0,blocked:s.blocked})}),{blockReason:t.blockReason,safetyRatings:e,blockReasonMessage:t.blockReasonMessage}}var rn=/^data\: (.*)(?:\n\n|\r\r|\r\n\r\n)/;async function Qi(t,e,n){let s=t.body.pipeThrough(new TextDecoderStream("utf8",{fatal:!0})),i=nr(s),[r,o]=i.tee(),{response:a,firstValue:c}=await Zi(o,e,n);return{stream:tr(r,e,n),response:a,firstValue:c}}async function Zi(t,e,n){let[s,i]=t.tee(),r=s.getReader(),{value:o}=await r.read();return{firstValue:o,response:er(i,e,n)}}async function er(t,e,n){let s=[],i=t.getReader();for(;;){let{done:r,value:o}=await i.read();if(r){let a=sr(s);return e.backend.backendType===v.GOOGLE_AI&&(a=ct(a)),pe(a,n)}s.push(o)}}async function*tr(t,e,n){let s=t.getReader();for(;;){let{value:i,done:r}=await s.read();if(r)break;let o;e.backend.backendType===v.GOOGLE_AI?o=pe(ct(i),n):o=pe(i,n);let a=o.candidates?.[0];!a?.content?.parts&&!a?.finishReason&&!a?.citationMetadata&&!a?.urlContextMetadata||(yield o)}}function nr(t){let e=t.getReader();return new ReadableStream({start(s){let i="";return r();function r(){return e.read().then(({value:o,done:a})=>{if(a){if(i.trim()){s.error(new d(u.PARSE_FAILED,"Failed to parse stream"));return}s.close();return}i+=o;let c=i.match(rn),l;for(;c;){try{l=JSON.parse(c[1])}catch{s.error(new d(u.PARSE_FAILED,`Error parsing JSON response: "${c[1]}`));return}s.enqueue(l),i=i.substring(c[0].length),c=i.match(rn)}return r()})}}})}function sr(t){let n={promptFeedback:t[t.length-1]?.promptFeedback};for(let s of t)if(s.candidates)for(let i of s.candidates){let r=i.index||0;n.candidates||(n.candidates=[]),n.candidates[r]||(n.candidates[r]={index:i.index}),n.candidates[r].citationMetadata=i.citationMetadata,n.candidates[r].finishReason=i.finishReason,n.candidates[r].finishMessage=i.finishMessage,n.candidates[r].safetyRatings=i.safetyRatings,n.candidates[r].groundingMetadata=i.groundingMetadata;let o=i.urlContextMetadata;if(typeof o=="object"&&o!==null&&Object.keys(o).length>0&&(n.candidates[r].urlContextMetadata=o),i.content){if(!i.content.parts)continue;n.candidates[r].content||(n.candidates[r].content={role:i.content.role||"user",parts:[]});for(let a of i.content.parts){if("text"in a&&a.text==="")continue;if(Object.keys(a).length===0)throw new d(u.INVALID_CONTENT,"Part should have at least one property, but there are none. This is likely caused by a malformed response from the backend.");let c=C({...a});Object.keys(c).length>0&&n.candidates[r].content.parts.push(c)}}}return n}var ir=[u.FETCH_ERROR,u.ERROR,u.API_NOT_ENABLED];async function mn(t,e,n,s){if(!e)return{response:await s(),inferenceSource:x.IN_CLOUD};switch(e.mode){case y.ONLY_ON_DEVICE:if(await e.isAvailable(t))return{response:await n(),inferenceSource:x.ON_DEVICE};throw new d(u.UNSUPPORTED,"Inference mode is ONLY_ON_DEVICE, but an on-device model is not available.");case y.ONLY_IN_CLOUD:return{response:await s(),inferenceSource:x.IN_CLOUD};case y.PREFER_IN_CLOUD:try{return{response:await s(),inferenceSource:x.IN_CLOUD}}catch(i){if(i instanceof d&&ir.includes(i.code)&&await e.isAvailable(t))return{response:await n(),inferenceSource:x.ON_DEVICE};throw i}case y.PREFER_ON_DEVICE:return await e.isAvailable(t)?{response:await n(),inferenceSource:x.ON_DEVICE}:{response:await s(),inferenceSource:x.IN_CLOUD};default:throw new d(u.ERROR,`Unexpected infererence mode: ${e.mode}`)}}async function rr(t,e,n,s){return n=pn(n),t.backend.backendType===v.GOOGLE_AI&&(n=gn(n)),it({task:"streamGenerateContent",model:e,apiSettings:t,stream:!0,singleRequestOptions:s},JSON.stringify(n))}async function En(t,e,n,s,i){let r=await mn(n,s,()=>s.generateContentStream(n),()=>rr(t,e,n,i));return Qi(r.response,t,r.inferenceSource)}async function or(t,e,n,s){return n=pn(n),t.backend.backendType===v.GOOGLE_AI&&(n=gn(n)),it({model:e,task:"generateContent",apiSettings:t,stream:!1,singleRequestOptions:s},JSON.stringify(n))}async function bn(t,e,n,s,i){let r=await mn(n,s,()=>s.generateContent(n),()=>or(t,e,n,i)),o=await ar(r.response,t);return{response:pe(o,r.inferenceSource)}}async function ar(t,e){let n=await t.json();return e.backend.backendType===v.GOOGLE_AI?ct(n):n}var on="SILENT_ERROR",an=10,tt=class{constructor(e,n,s){this.params=n,this.requestOptions=s,this._history=[],this._sendPromise=Promise.resolve(),this._apiSettings=e}async getHistory(){return await this._sendPromise,D(this._history).map(e=>({...e,parts:e.parts?e.parts.map(C):[]}))}async _sendMessage(e,n){let s={};await this._sendPromise;let i=[];return this._sendPromise=this._sendPromise.then(async()=>{let r,o=0,a=this.requestOptions?.maxSequentialFunctionCalls??an;do{let c;if(r){o++;let f=await this._callFunctionsAsNeeded(r);c=Y(f)}else c=Y(e);let l=this._formatRequest(c,[...i]);i.push(c);let h=await this._callGenerateContent(l,n);if(h)if(s=h,r=this._getCallableFunctionCalls(h.response),h.response.candidates&&h.response.candidates.length>0){let f={parts:h.response.candidates?.[0].content.parts||[],role:h.response.candidates?.[0].content.role||"model"};i.push(D(f))}else{let f=F(h.response);f&&E.warn(`sendMessage() was unsuccessful. ${f}. Inspect response object for details.`)}else r=void 0}while(r&&o<a);r&&o>=a&&E.warn(`Automatic function calling exceeded the limit of ${a} function calls. Returning last model response.`)}),await this._sendPromise,this._history=this._history.concat(i),s}async _sendMessageStream(e,n){await this._sendPromise;let s=[],r=(async()=>{let o,a=0,c=this.requestOptions?.maxSequentialFunctionCalls??an,l;do{let h;if(o){a++;let g=await this._callFunctionsAsNeeded(o);h=Y(g)}else h=Y(e);let f=this._formatRequest(h,[...s]);if(s.push(h),l=await this._callGenerateContentStream(f,n),o=this._getCallableFunctionCalls(l.firstValue),o&&l.firstValue&&l.firstValue.candidates&&l.firstValue.candidates.length>0){let g={...l.firstValue.candidates[0].content};g.role||(g.role="model"),s.push(g)}}while(o&&a<c);return o&&a>=c&&E.warn(`Automatic function calling exceeded the limit of ${c} function calls. Returning last model response.`),{stream:l.stream,response:l.response}})();return this._sendPromise=this._sendPromise.then(async()=>r).catch(o=>{throw new Error(on)}).then(o=>o.response).then(o=>{if(o.candidates&&o.candidates.length>0){this._history=this._history.concat(s);let a={...o.candidates[0].content};a.role||(a.role="model"),this._history.push(D(a))}else{let a=F(o);a&&E.warn(`sendMessageStream() was unsuccessful. ${a}. Inspect response object for details.`)}}).catch(o=>{o.message!==on&&o.name!=="AbortError"&&E.error(o)}),r}_getCallableFunctionCalls(e){let n=this.params?.tools?.find(i=>i.functionDeclarations);if(!n?.functionDeclarations)return;let s=dn(e);if(s){for(let i of s)if(!n.functionDeclarations?.some(o=>o.name===i.name&&typeof o.functionReference=="function"))return;return s}}async _callFunctionsAsNeeded(e){let n=[],s=[],i=this.params?.tools?.find(r=>r.functionDeclarations);if(i&&i.functionDeclarations){for(let o of e){let a=i.functionDeclarations.find(c=>c.name===o.name);if(a?.functionReference){let c=Promise.resolve(a.functionReference(o.args)).catch(l=>{let h=new d(u.ERROR,`Error in user-defined function "${a.name}": ${l.message}`);throw h.stack=l.stack,h});n.push({name:o.name,id:o.id,results:c}),s.push(c)}}await Promise.all(s);let r=[];for(let{name:o,id:a,results:c}of n){let l={name:o,response:await c};a&&(l.id=a),r.push({type:"functionResponse",functionResponse:l})}return r}else throw new d(u.REQUEST_ERROR,'No function declarations were provided in "tools".')}};var cr=["text","inlineData","functionCall","functionResponse","thought","thoughtSignature"],lr={user:["text","inlineData","functionResponse"],function:["functionResponse"],model:["text","functionCall","thought","thoughtSignature"],system:["text"]},cn={user:["model"],function:["model"],model:["user","function"],system:[]};function ur(t){let e=null;for(let n of t){let{role:s,parts:i}=n;if(!e&&s!=="user")throw new d(u.INVALID_CONTENT,`First Content should be with role 'user', got ${s}`);if(!nn.includes(s))throw new d(u.INVALID_CONTENT,`Each item should include role field. Got ${s} but valid roles are: ${JSON.stringify(nn)}`);if(!Array.isArray(i))throw new d(u.INVALID_CONTENT,"Content should have 'parts' property with an array of Parts");if(i.length===0)throw new d(u.INVALID_CONTENT,"Each Content should have at least one part");let r={text:0,inlineData:0,functionCall:0,functionResponse:0,thought:0,thoughtSignature:0,fileData:0,executableCode:0,codeExecutionResult:0};for(let a of i){if(a.type)r[a.type]+=1;else for(let c of["text","inlineData","functionCall","functionResponse","fileData","executableCode","codeExecutionResult"])c in a&&(r[c]+=1);"thought"in a&&a.thought&&(r.thought+=1),"thoughtSignature"in a&&a.thoughtSignature&&(r.thoughtSignature+=1)}let o=lr[s];for(let a of cr)if(!o.includes(a)&&r[a]>0)throw new d(u.INVALID_CONTENT,`Content with role '${s}' can't contain '${a}' part`);if(e&&!cn[s].includes(e.role))throw new d(u.INVALID_CONTENT,`Content with role '${s}' can't follow '${e.role}'. Valid previous roles: ${JSON.stringify(cn)}`);e=n}}var nt=class extends tt{constructor(e,n,s,i,r){super(e,i,r),this.model=n,this.chromeAdapter=s,this.params=i,this.requestOptions=r,i?.history&&(ur(i.history),this._history=D(i.history)),this.params?.systemInstruction!=null&&(this.params={...this.params,systemInstruction:rt(this.params.systemInstruction)})}_formatRequest(e,n){return{safetySettings:this.params?.safetySettings,generationConfig:this.params?.generationConfig,tools:this.params?.tools,toolConfig:this.params?.toolConfig,systemInstruction:this.params?.systemInstruction,contents:[...this._history,...n,e]}}_callGenerateContent(e,n){return bn(this._apiSettings,this.model,e,this.chromeAdapter,{...this.requestOptions,...n})}_callGenerateContentStream(e,n){return En(this._apiSettings,this.model,e,this.chromeAdapter,{...this.requestOptions,...n})}async sendMessage(e,n){return this._sendMessage(e,n)}async sendMessageStream(e,n){return this._sendMessageStream(e,n)}};async function dr(t,e,n,s){n=Yi(n);let i="";if(t.backend.backendType===v.GOOGLE_AI){let o=Ji(n,e);i=JSON.stringify(o)}else i=JSON.stringify(n);return(await it({model:e,task:"countTokens",apiSettings:t,stream:!1,singleRequestOptions:s},i)).json()}async function hr(t,e,n,s,i){if(s?.mode===y.ONLY_ON_DEVICE)throw new d(u.UNSUPPORTED,"countTokens() is not supported for on-device models.");return dr(t,e,n,i)}var st=class extends Ze{constructor(e,n,s,i){super(e,n.model),this.chromeAdapter=i,this.generationConfig=n.generationConfig||{},fr(this.generationConfig),this.safetySettings=n.safetySettings||[],this.tools=n.tools,this.toolConfig=n.toolConfig,this.systemInstruction=rt(n.systemInstruction),this.requestOptions=s||{}}async initializeDeviceModel(e){if(!this.chromeAdapter||this.chromeAdapter.mode===y.ONLY_IN_CLOUD)return;if(await this.chromeAdapter.downloadIfAvailable(e)===k.UNAVAILABLE){let s=new d(u.API_NOT_ENABLED,"Local LanguageModel API not available in this environment.");if(this.chromeAdapter.mode===y.ONLY_ON_DEVICE)throw s;E.debug(s.message)}await this.chromeAdapter.downloadPromise}async generateContent(e,n){let s=qe(e);return bn(this._apiSettings,this.model,{generationConfig:this.generationConfig,safetySettings:this.safetySettings,tools:this.tools,toolConfig:this.toolConfig,systemInstruction:this.systemInstruction,...s},this.chromeAdapter,{...this.requestOptions,...n})}async generateContentStream(e,n){let s=qe(e),{stream:i,response:r}=await En(this._apiSettings,this.model,{generationConfig:this.generationConfig,safetySettings:this.safetySettings,tools:this.tools,toolConfig:this.toolConfig,systemInstruction:this.systemInstruction,...s},this.chromeAdapter,{...this.requestOptions,...n});return{stream:i,response:r}}startChat(e){return new nt(this._apiSettings,this.model,this.chromeAdapter,{tools:this.tools,toolConfig:this.toolConfig,systemInstruction:this.systemInstruction,generationConfig:this.generationConfig,safetySettings:this.safetySettings,...e},this.requestOptions)}async countTokens(e,n){let s=qe(e);return hr(this._apiSettings,this.model,s,this.chromeAdapter,{...this.requestOptions,...n})}};function fr(t){if(t.thinkingConfig?.thinkingBudget!=null&&t.thinkingConfig?.thinkingLevel)throw new d(u.UNSUPPORTED,"Cannot set both thinkingBudget and thinkingLevel in a config.");if(t.responseSchema!=null&&t.responseJsonSchema!=null)throw new d(u.UNSUPPORTED,"Cannot set both responseSchema and responseJsonSchema in a config.");if((t.responseSchema!=null||t.responseJsonSchema!=null)&&t.responseMimeType!=="application/json"&&t.responseMimeType!=="text/x.enum")throw new d(u.UNSUPPORTED,'responseMimeType must be set to "application/json" or "text/x.enum" if responseSchema or responseJsonSchema are set.')}var pr="audio-processor",so=`
  class AudioProcessor extends AudioWorkletProcessor {
    constructor(options) {
      super();
      this.targetSampleRate = options.processorOptions.targetSampleRate;
      // 'sampleRate' is a global variable available inside the AudioWorkletGlobalScope,
      // representing the native sample rate of the AudioContext.
      this.inputSampleRate = sampleRate;
    }

    /**
     * This method is called by the browser's audio engine for each block of audio data.
     * Input is a single input, with a single channel (input[0][0]).
     */
    process(inputs) {
      const input = inputs[0];
      if (input && input.length > 0 && input[0].length > 0) {
        const pcmData = input[0]; // Float32Array of raw audio samples.
        
        // Simple linear interpolation for resampling.
        const resampled = new Float32Array(Math.round(pcmData.length * this.targetSampleRate / this.inputSampleRate));
        const ratio = pcmData.length / resampled.length;
        for (let i = 0; i < resampled.length; i++) {
          resampled[i] = pcmData[Math.floor(i * ratio)];
        }

        // Convert Float32 (-1, 1) samples to Int16 (-32768, 32767)
        const resampledInt16 = new Int16Array(resampled.length);
        for (let i = 0; i < resampled.length; i++) {
          const sample = Math.max(-1, Math.min(1, resampled[i]));
          if (sample < 0) {
            resampledInt16[i] = sample * 32768;
          } else {
            resampledInt16[i] = sample * 32767;
          }
        }
        
        this.port.postMessage(resampledInt16);
      }
      // Return true to keep the processor alive and processing the next audio block.
      return true;
    }
  }

  // Register the processor with a name that can be used to instantiate it from the main thread.
  registerProcessor('${pr}', AudioProcessor);
`;function yn(t=se(),e){t=Z(t);let n=K(t,H),s=e?.backend??new U,i={useLimitedUseAppCheckTokens:e?.useLimitedUseAppCheckTokens??!1},r=xi(s),o=n.getImmediate({identifier:r});return o.options=i,o}var gr=["mode","onDeviceParams","inCloudParams"];function ge(t,e,n){let s=e,i;if(s.mode){for(let a of Object.keys(e))gr.includes(a)||E.warn(`When a hybrid inference mode is specified (mode is currently set to ${s.mode}), "${a}" cannot be configured at the top level. Configuration for in-cloud and on-device must be done separately in inCloudParams and onDeviceParams. Configuration values set outside of inCloudParams and onDeviceParams will be ignored.`);i=s.inCloudParams||{model:Li}}else i=e;if(!i.model)throw new d(u.NO_MODEL,"Must provide a model name. Example: getGenerativeModel({ model: 'my-model-name' })");let r=t.chromeAdapterFactory?.(s.mode,typeof window>"u"?void 0:window,s.onDeviceParams),o=new st(t,i,n,r);return o._apiSettings.inferenceMode=s.mode,o}function mr(){P(new _(H,Fi,"PUBLIC").setMultipleInstances(!0)),T(en,Xe),T(en,Xe,"esm2020")}mr();var G={apiKey:"AIzaSyB4txGDRr1zyC3QyEp9XIsHP6TivENHArw",authDomain:"guido-40bad.firebaseapp.com",projectId:"guido-40bad",storageBucket:"guido-40bad.firebasestorage.app",messagingSenderId:"226558426073",appId:"1:226558426073:web:e4889eec4a1030646537c8"},me="REPLACE_ME",wn="24312928-5e3b-401e-9c72-62e2566c4fd8",lt="gemini-3.5-flash-lite";function Er(t){return t==="hi-IN"?"Write the instruction in simple Hindi (Devanagari script).":t==="pa-IN"?"Write the instruction in simple Punjabi (Gurmukhi script).":"Write the instruction in simple English."}function br(t){return t.length?t.map(e=>`${e.n}. [${e.field?`text box, ${e.field}`:e.role||e.tag}] ${e.label||"(no label)"}`).join(`
`):"(nothing clickable on this page)"}function yr(t){let e="",n="";try{let s=new URL(t);e=s.hostname,n=s.pathname}catch{}return e==="docs.google.com"&&n.startsWith("/spreadsheets")?`This is Google Sheets. Spreadsheet cells are NOT in the list, and you must NOT plan steps to select cells: Sheets picks up the table by itself when a chart is added.
To add a chart: click "Insert" in the menu bar (target "Insert"), then the menu item "Chart" (target "Chart"). The Chart editor opens on the right; click its "Chart type" box, then the chart they asked for (target e.g. "Pie chart" or "Column chart").
To select cells when a task really needs it: type the range (e.g. A1:B7) into the "Name box" text box, then a step with target "" and the instruction "Press Enter".
`:e==="docs.google.com"&&n.startsWith("/document")?`This is Google Docs. The page text is not in the list. Menus are in the menu bar ("Insert", "Format"\u2026); toolbar buttons have names like "Bold", "Font size", "Insert link".
`:e==="mail.google.com"?`This is Gmail. To write an email: click "Compose"; a New Message window opens with the fields "To recipients", "Subject" and "Message Body", and a "Send" button. Plan ALL of these steps now, even though the window isn't open yet (type steps for To, Subject and the message, then Send).
`:e==="aistudio.google.com"?`This is Google AI Studio. API keys are under "Get API key" (a link or button in the left menu or at the top). On the API keys page, the button is "Create API key".
`:""}function _n(t,e,n,s,i,r=""){return`You guide an elderly first-time computer user through a task on a website, one small step at a time.
Task: "${t}"
${r?`They just finished this task on the same site: "${r}". The new task may follow on from it.
`:""}Page now: "${e}" (${n})
${yr(n)}
Elements visible now ("text box, empty/filled" tells you if something is typed in it):
${br(s)}

Write the full list of steps from this page to the end of the task (at most 8).
For each step:
- "instruction": one short friendly sentence, under 14 words. ${Er(i)}
- "target": the label of the thing to click or type into, copied EXACTLY as it appears in the list above. For steps on later pages, use the label it will most likely have. Use "" ONLY for a step with nothing to click, such as "Press Enter".
- "controlKind": button, link, field, tab, checkbox, slider or other.
- "action": "type" when the user must type, then "text" = the words to type; otherwise "click" and "text" = "".
If the task is too unclear to plan (for example "send it" with no idea what or to whom), return no steps and ask ONE short question in "clarify" (in the same language).
Answer ONLY with JSON:
{"clarify":"","steps":[{"instruction":"Type India in the search box.","target":"Search Wikipedia","controlKind":"field","action":"type","text":"India"},{"instruction":"Click the Search button.","target":"Search","controlKind":"button","action":"click","text":""}]}`}var wr=new Set(["button","link","field","tab","checkbox","slider","other"]);function Sn(t){return t.done?.length?`${t.done.slice(-6).join("; ")} (already done on this site: plan ONLY the remaining steps from the page shown now)`:t.previous??""}function An(t){let e=t.indexOf("{"),n=t.lastIndexOf("}");if(e<0||n<=e)return null;try{let s=JSON.parse(t.slice(e,n+1)),i=typeof s.clarify=="string"?s.clarify.trim():"",r=(Array.isArray(s.steps)?s.steps:[]).map(o=>({instruction:String(o.instruction??"").trim(),target:String(o.target??o.findDescription??"").trim(),controlKind:wr.has(String(o.controlKind))?o.controlKind:"other",action:o.action==="type"?"type":"click",text:typeof o.text=="string"?o.text.slice(0,80):""})).filter(o=>o.instruction&&(o.target||/\b(press|enter|return|wait)\b|दबाएँ|दबाइए|ਦਬਾਓ/i.test(o.instruction))).slice(0,8);for(let o=1;o<r.length;o++){let a=r[o].target.toLowerCase();if(a&&r.slice(0,o).some(c=>c.target.toLowerCase()===a)){r.length=o;break}}return!r.length&&!i?null:{clarify:r.length?"":i,steps:r}}catch{return null}}var _r=60;function Tn(t,e){let n="";try{n=new URL(t).hostname}catch{}return/^(docs|sheets|slides|aistudio|mail)\.google\.com$/.test(n)||e>_r?"cloud":"device"}var ut=45e3,Ee=null,Cn=null,In=null,dt=null,On=!1;function ht(){return!!G.apiKey&&!/REPLACE_ME/.test(`${G.apiKey}${G.projectId}${G.appId}`)}function be(){if(Ee)return Ee;if(!ht())throw new Error("Firebase isn't set up in this build (src/firebase-config.ts)");let t=Me(G);self.FIREBASE_APPCHECK_DEBUG_TOKEN=wn;try{let n=me&&me!=="REPLACE_ME"?new oe(me):new ae({getToken:()=>Promise.reject(new Error("No App Check provider: register the debug token"))});Zt(t,{provider:n,isTokenAutoRefreshEnabled:!0})}catch(n){console.error("WAYLO_FIREBASE App Check init failed",n)}let e=yn(t,{backend:new U});return dt=e,Ee=ge(e,{mode:y.PREFER_ON_DEVICE,inCloudParams:{model:lt}}),Ee}async function go(t){if(On||!ht())return;On=!0;let e=be();if(typeof e.initializeDeviceModel=="function")try{await e.initializeDeviceModel(n=>t?.(Math.round(n*100)))}catch(n){console.warn("WAYLO_FIREBASE Gemini Nano not available here; the cloud model will answer",n)}}function Sr(t){return t==="device"?be():(be(),In??=ge(dt,{mode:y.PREFER_IN_CLOUD,inCloudParams:{model:lt}}),In)}async function Rn(t,e,n="device"){let s=performance.now(),i=await Promise.race([Sr(n).generateContent(t),new Promise((a,c)=>setTimeout(()=>c(new Error(`Gemini took longer than ${ut/1e3} s`)),ut))]),r=i.response.inferenceSource,o=r==="on_device"||r==="ON_DEVICE"?"on_device":"cloud";return console.info(`WAYLO_FIREBASE fn=${e} route=${n} source=${o} latencyMs=${Math.round(performance.now()-s)}`),{text:i.response.text(),source:o}}async function mo(t,e,n,s,i,r={}){let o=Tn(n,s.length),{text:a,source:c}=await Rn(_n(t,e,n,s,i,Sn(r)),"plan",o),l=An(a);if(!l)throw new Error("Gemini's plan couldn't be read");return console.info(`WAYLO_PLAN firebase ${l.steps.length} steps (source=${c}): ${l.steps.map(h=>h.target).join(" \u2192 ")}`),{steps:l.steps,clarify:l.clarify,source:c}}async function Eo(t){let{text:e}=await Rn(`${t}
Answer in plain words for an elderly first-time computer user. Keep it short.`,"ask");return e.trim()}async function bo(t){if(!ht())return null;be(),Cn??=ge(dt,{mode:y.ONLY_ON_DEVICE});let e=performance.now();try{let n=await Promise.race([Cn.generateContent(t),new Promise((s,i)=>setTimeout(()=>i(new Error("on-device check timed out")),ut))]);return console.info(`WAYLO_FIREBASE fn=safety source=on_device latencyMs=${Math.round(performance.now()-e)}`),n.response.text()}catch(n){return console.info("WAYLO_FIREBASE fn=safety on-device model not available; local rules only",n),null}}export{Eo as ask,bo as checkPrivately,ht as configured,mo as plan,go as warmUp};
/*! Bundled license information:

@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/logger/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2022 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2022 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2020 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/component/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/app/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2023 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/app/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

firebase/app/dist/esm/index.esm.js:
@firebase/app-check/dist/esm/index.esm.js:
@firebase/app-check/dist/esm/index.esm.js:
@firebase/app-check/dist/esm/index.esm.js:
@firebase/app-check/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/app-check/dist/esm/index.esm.js:
@firebase/app-check/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2024 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2024 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2024 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2026 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2024 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/ai/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2026 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
*/
