const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const KEY="myLifeHQ.v1", VIEW_KEY="myLifeHQ.lastView.v1";
let data=JSON.parse(localStorage.getItem(KEY)||'{"tasks":[],"goals":[],"notes":""}');
let filter="open",category="All",tokenClient=null,gapiReady=false,accessToken=null;
let calendarMode="month",calendarCursor=new Date(),selectedDate=new Date(),scheduleLayout="grid";
const GOOGLE_SESSION_KEY="myLifeHQ.googleSession.v2";
const CLIENT_ID="538397135883-jcuc1iei6dvt44j4supbh2r3712tm9io.apps.googleusercontent.com";
const SCOPES="https://www.googleapis.com/auth/calendar.events.owned";
const LIST_SCOPE="https://www.googleapis.com/auth/calendar.calendarlist.readonly", MULTI_PREF="myLifeHQ.multiCalendar.v1", ACTIVE_CAL_KEY="myLifeHQ.activeCalendar.v1";
let calendarListAllowed=false, calendarListReady=false, calendars=[{id:"primary",name:"Primary calendar"}], activeCalendar="primary", categoryFilter="all", searchRange=null, eventsLoaded=false;
let calendarEvents=[], editEvent=null, editSnapshot=null, lastFormStart="", monthShowAll=false, calendarRequest=0;
const save=()=>{localStorage.setItem(KEY,JSON.stringify(data));reconcileTasks();notificationTaskChange()};
const safe=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const dateLabel=d=>d?new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"}):"";
function renderTasks(target,items){renderRichTaskList(target,items)}
function render(){const open=data.tasks.filter(t=>!t.done);$("#openCount").textContent=open.length;$("#goalCount").textContent=data.goals.length;const today=dateKey(new Date());$("#todayDate").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();renderTasks("#todayTasks",open.filter(t=>!t.date||t.date<=today).sort(taskSort).slice(0,3));renderTagFilter();let items=data.tasks.filter(taskMatchesView).filter(t=>(!taskTagFilter||t.tags?.includes(taskTagFilter))&&(!taskListFilter||t.list===taskListFilter)).sort(taskSort);renderTasks("#allTasks",items);renderCalendarTaskList();renderVision();if(goalDetailId&&$("#goalDetailsDialog").open)renderGoalDetails()}
function showView(name,persist=true){$$('.view').forEach(v=>v.classList.toggle('active',v.id===name+'View'));$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===name));if(persist)localStorage.setItem(VIEW_KEY,name);window.scrollTo(0,0);if(name==="tasks")loadCalendarTasks();if(name==="vision")queueVisionSync(true);if(name==="calendar"){updateNowLine();const sc=$("#timelineScroll");if(sc?.clientHeight&&!sc.dataset.positioned)positionTimeline()}}
$$('.nav-item').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));$$('[data-go]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.go)));
$("#taskForm").addEventListener("submit",e=>{e.preventDefault();const title=$("#taskInput").value.trim();if(!title)return;openTaskEditor(null,{title,date:$("#taskDate").value})});
document.addEventListener("change",e=>{if(e.target.matches("[data-check]")){completeRichTask(e.target.dataset.check,e.target.checked)}});
document.addEventListener("click",e=>{const editTask=e.target.closest("[data-edit-task]");if(editTask){const task=data.tasks.find(t=>t.id===editTask.dataset.editTask);if(task)openTaskEditor(task);return}const del=e.target.closest("[data-delete]");if(del&&confirm("Delete this task on all synced devices?")){data.tasks=data.tasks.filter(t=>t.id!==del.dataset.delete);save();render()}const cat=e.target.closest("[data-category]");if(cat){category=cat.dataset.category;render()}const f=e.target.closest("[data-filter]");if(f){filter=f.dataset.filter;$$('.filter').forEach(x=>x.classList.toggle('active',x===f));render()}});

$("#notesArea").value=data.notes||"";$("#notesArea").addEventListener("input",()=>{data.notes=$("#notesArea").value;save();$("#notesStatus").textContent="Saved on this device automatically."});
$("#settingsBtn").addEventListener("click",()=>$("#settingsDialog").showModal());$("#exportBtn").addEventListener("click",()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="my-life-hq-backup.json";a.click();URL.revokeObjectURL(a.href)});$("#clearBtn").addEventListener("click",()=>{if(confirm(taskCloud.url?"Clear local notes? Synced tasks, goals, projects and vision cards will be kept.":"Delete all goals, tasks, projects, vision cards and notes saved in this browser? This cannot be undone unless you exported a backup.")){clearLocalAppData();$("#notesArea").value="";render();$("#settingsDialog").close()}});
function setCalendarStatus(message,connected=false){$("#calendarStatus").textContent=message;$("#homeCalendarStatus").textContent=connected?"Google Calendar connected.":"Connect your calendar to see upcoming events.";$("#calendarBadge").textContent=connected?"CONNECTED":"NOT CONNECTED";$("#connectCalendarBtn").hidden=connected;$("#disconnectCalendarBtn").hidden=!connected;$("#addCalendarEventBtn").disabled=!connected}
function googleErrorText(err){const e=err?.result?.error||err?.error||err?.body||err;const message=e?.message||e?.error_description||err?.message||"Unknown Google Calendar error";const code=e?.code||err?.status||err?.statusCode||"";return `${code?`Google error ${code}: `:""}${String(message).slice(0,180)}`}
function loadGoogleLibraries(){return new Promise((resolve,reject)=>{let tries=0;const timer=setInterval(()=>{if(window.gapi&&window.google?.accounts?.oauth2){clearInterval(timer);window.gapi.load('client',async()=>{try{await window.gapi.client.init({discoveryDocs:['https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest']});gapiReady=true;tokenClient=window.google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPES,error_callback:()=>setCalendarStatus("Google authorization was closed.",!!accessToken),callback:async response=>{if(response.error){setCalendarStatus("Google sign-in was not completed. Please try again.",!!accessToken);return}
 const granted=String(response.scope||"").split(" ");if(!response.access_token||(!granted.includes(SCOPES)&&!granted.includes("https://www.googleapis.com/auth/calendar.events")&&!granted.includes("https://www.googleapis.com/auth/calendar"))){setCalendarStatus("Calendar access was not granted.",!!accessToken);return}
 calendarListAllowed=granted.includes(LIST_SCOPE)||granted.includes("https://www.googleapis.com/auth/calendar.calendarlist")||granted.includes("https://www.googleapis.com/auth/calendar");accessToken=response.access_token;const expiresAt=Date.now()+(Number(response.expires_in||3600)*1000)-60000;localStorage.setItem(GOOGLE_SESSION_KEY,JSON.stringify({accessToken,expiresAt,scope:SCOPES,calendarListAllowed}));window.gapi.client.setToken({access_token:accessToken});setCalendarStatus('Connected to Google Calendar.',true);await loadOwnedCalendars();await fetchCalendarEvents()}});resolve()}catch(err){reject(err)}})}else if(++tries>100){clearInterval(timer);reject(new Error('Google sign-in libraries did not load. Check your internet connection and reload the app.'))}},100)})}
async function connectCalendar(){setCalendarStatus('Opening Google sign-in…');try{if(!tokenClient)await loadGoogleLibraries();tokenClient.requestAccessToken({prompt:'consent',scope:localStorage.getItem(MULTI_PREF)==="yes"?SCOPES+" "+LIST_SCOPE:SCOPES})}catch(err){setCalendarStatus(err.message||'Could not start Google sign-in.')}}
async function restoreCalendarSession(){try{if(!tokenClient)await loadGoogleLibraries();const saved=JSON.parse(localStorage.getItem(GOOGLE_SESSION_KEY)||'null');if(!saved?.accessToken||!saved?.expiresAt||saved.expiresAt<=Date.now()||saved.scope!==SCOPES){localStorage.removeItem(GOOGLE_SESSION_KEY);setCalendarStatus('Connect Google Calendar to load your schedule.');return}accessToken=saved.accessToken;calendarListAllowed=!!saved.calendarListAllowed;window.gapi.client.setToken({access_token:accessToken});setCalendarStatus('Restoring your Google Calendar connection…',true);await loadOwnedCalendars();await fetchCalendarEvents()}catch(err){const detail=googleErrorText(err);setCalendarStatus(`Could not restore Google Calendar: ${detail}. Saved session was kept.`,false)}}
async function loadOwnedCalendars(){
 calendars=[{id:"primary",name:"Primary calendar"}];calendarListReady=false;activeCalendar="primary";
 if(calendarListAllowed){try{let pageToken,owned=[];do{const response=await calendarClient().calendarList.list({minAccessRole:"owner",maxResults:250,...(pageToken?{pageToken}:{})});owned.push(...(response.result.items||[]));pageToken=response.result.nextPageToken}while(pageToken);const list=owned.filter(c=>c.accessRole==="owner"&&!c.deleted).map(c=>({id:c.primary?"primary":c.id,name:c.summaryOverride||c.summary||"Untitled calendar"}));if(!list.some(c=>c.id==="primary"))list.unshift(calendars[0]);calendars=list;calendarListReady=true;localStorage.setItem(MULTI_PREF,"yes");const saved=localStorage.getItem(ACTIVE_CAL_KEY);if(saved==="__all__"&&calendars.length>1||calendars.some(c=>c.id===saved))activeCalendar=saved;$("#multiCalendarStatus").textContent=""}
 catch(err){$("#multiCalendarStatus").textContent="Could not list other calendars: "+googleErrorText(err)+". Your primary calendar is still available."}}
 else{$("#multiCalendarStatus").textContent="Enable multiple calendars to see your other owned calendars."}
 updateCalendarSelectors();
}
function updateOptionsSummary(){
 const name=activeCalendar==="__all__"?"All owned calendars":calendars.find(c=>c.id===activeCalendar)?.name||"Primary calendar";
 const filter=categoryFilter==="uncategorized"?"Uncategorized":categoryFilter.startsWith("cat:")?categoryFilter.slice(4):"";
 $("#calendarOptionsSummary").textContent=[name,filter,searchRange?"Search active":""].filter(Boolean).join(" · ");
}
function updateCalendarSelectors(){
 const markup=calendars.map(c=>`<option value="${safe(c.id)}">${safe(c.name)}</option>`).join("");
 $("#calendarSelector").innerHTML=(calendars.length>1?'<option value="__all__">All owned calendars</option>':"")+markup;
 $("#calendarSelector").value=activeCalendar;$("#eventCalendar").innerHTML=markup;
 $("#enableMultiCalendarBtn").hidden=calendarListReady;updateOptionsSummary();
}
function enableMultipleCalendars(){if(!accessToken||!tokenClient){connectCalendar();return}setCalendarStatus("Opening Google authorization…",true);tokenClient.requestAccessToken({scope:SCOPES+" "+LIST_SCOPE,prompt:"consent"})}
function chosenCalendars(){return activeCalendar==="__all__"?calendars:calendars.filter(c=>c.id===activeCalendar)}
function calendarName(event){return calendars.find(c=>c.id===(event?._calendarId||"primary"))?.name||event?._calendarName||"Primary calendar"}
function eventKey(event){return JSON.stringify([event._calendarId||"primary",event.id])}
function eventCalendarId(event){return event?._calendarId||"primary"}
function defaultEventCalendar(){return activeCalendar==="__all__"?"primary":activeCalendar}
function matchesCategory(e){return categoryFilter==="all"||categoryFilter==="uncategorized"&&!eventCategory(e)||categoryFilter.startsWith("cat:")&&eventCategory(e)===categoryFilter.slice(4)}
function updateCategoryFilter(){const options=[...new Set([...savedCategories(),...calendarEvents.map(eventCategory)].filter(Boolean))].sort((a,b)=>a.localeCompare(b));$("#eventCategoryFilter").innerHTML='<option value="all">All categories</option><option value="uncategorized">Uncategorized</option>'+options.map(c=>`<option value="cat:${safe(c)}">${safe(c)}</option>`).join("");if(categoryFilter.startsWith("cat:")&&!options.includes(categoryFilter.slice(4)))categoryFilter="all";$("#eventCategoryFilter").value=categoryFilter;updateOptionsSummary()}
function setSearchMode(on){$("#exitSearchBtn").hidden=!on;$("#calendarNavigation").hidden=on;$("#calendarModeSwitch").hidden=on;updateOptionsSummary()}
function renderSearch(){const items=calendarEvents.filter(matchesCategory).sort((a,b)=>eventStart(a)-eventStart(b));$("#calendarRangeTitle").textContent="Search results";$("#calendarGrid").innerHTML=`<div class="search-results"><div class="month-agenda-title"><h3>${items.length} match${items.length===1?"":"es"}</h3><span>${safe(searchRange.from)} – ${safe(searchRange.to)}</span></div>${items.length?items.map(e=>`<section class="agenda-day"><strong class="search-date">${safe(eventStart(e).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"}))}</strong>${eventMarkup(e)}</section>`).join(""):'<p class="calendar-loading">No matching events found.</p>'}</div>`}
function viewBounds(){if(searchRange)return [new Date(searchRange.from+"T00:00:00"),shiftDate(new Date(searchRange.to+"T00:00:00"),1)];if(calendarMode==="month"){const first=monthStart(calendarCursor);return [first,new Date(first.getFullYear(),first.getMonth()+1,1)]}const start=calendarMode==="week"?startOfWeek(calendarCursor):new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),calendarCursor.getDate());return [start,shiftDate(start,calendarMode==="week"?7:1)]}
function exportEvents(){const [start,end]=viewBounds();return calendarEvents.filter(e=>e.start&&matchesCategory(e)&&eventStart(e)<end&&(eventEnd(e)>start||eventStart(e)>=start)).sort((a,b)=>eventStart(a)-eventStart(b))}
function displayEnd(e){if(e.end?.date)return dateKey(shiftDate(new Date(e.end.date+"T12:00:00"),-1));return eventEnd(e).toLocaleString()}
function csvCell(value){let v=String(value??"");if(/^[\s]*[=+@-]/.test(v)||/^[\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
function exportCSV(){if(!accessToken||!eventsLoaded){alert("Load your calendar first.");return}const rows=[["Title","Calendar","Category","Start","End","Location","Description"],...exportEvents().map(e=>[e.summary||"",calendarName(e),eventCategory(e),e.start.date||eventStart(e).toLocaleString(),displayEnd(e),e.location||"",e.description||""])];const content="\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="my-life-hq-schedule.csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function printSchedule(){if(!accessToken||!eventsLoaded){alert("Load your calendar first.");return}const [start,end]=viewBounds(),events=exportEvents();$("#calendarPrintArea").innerHTML=`<h1>My Life HQ · Schedule</h1><p>${safe(dateKey(start))} through ${safe(dateKey(shiftDate(end,-1)))} · ${events.length} events</p><table><thead><tr><th>Start</th><th>Event</th><th>Calendar / Category</th><th>Location</th></tr></thead><tbody>${events.map(e=>`<tr><td>${safe(e.start.date||eventStart(e).toLocaleString())}<small>Ends: ${safe(displayEnd(e))}</small></td><td>${safe(e.summary||"(No title)")}</td><td>${safe(calendarName(e))}<small>${safe(eventCategory(e))}</small></td><td>${safe(e.location||"")}</td></tr>`).join("")}</tbody></table>`;window.print()}
function monthStart(d){return new Date(d.getFullYear(),d.getMonth(),1)}
function startOfWeek(d){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-x.getDay());return x}
function shiftDate(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x}
function eventDate(e){return e.start.date||dateKey(new Date(e.start.dateTime))}
function eventStart(e){return e.start.date?new Date(e.start.date+"T00:00:00"):new Date(e.start.dateTime)}
function eventEnd(e){return e.end?.date?new Date(e.end.date+"T00:00:00"):new Date(e.end?.dateTime||e.start.dateTime)}
function eventsForDay(d){const start=new Date(d.getFullYear(),d.getMonth(),d.getDate()),end=shiftDate(start,1);return calendarEvents.filter(e=>matchesCategory(e)&&e.start && eventStart(e)<end && (eventEnd(e)>start || (eventStart(e)>=start && eventStart(e)<end))).sort((a,b)=>Number(!a.start.date)-Number(!b.start.date)||eventStart(a)-eventStart(b))}
// Hide linked buffer/drive entries only in the higher-level calendar views.
function viewEventsForDay(d,mode){const events=eventsForDay(d);return mode==="day"?events:events.filter(e=>!isTravelBlock(e))}
function eventTime(e){if(e.start.date)return "All day";return new Date(e.start.dateTime).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}
const EVENT_COLORS={"1":"#7986cb","2":"#33b679","3":"#8e24aa","4":"#e67c73","5":"#f6bf26","6":"#f4511e","7":"#039be5","8":"#616161","9":"#3f51b5","10":"#0b8043","11":"#d50000"};
function colorStyle(e){const color=EVENT_COLORS[String(e.colorId||"")];return color?` style="--event-color:${color}"`:""}
const CAT_KEY="myLifeHQ.calendarCategories.v1", CATEGORY_PROP="mlhq.category", TASK_PREFIX="mlhq.task.", MAX_TASKS=20, MAX_ATTACHMENTS=25;
let originalReminderResource=null;
let eventTasks=[], eventAttachments=[], eventReminders=[], originalAttachments=[], attachmentsDirty=false, driveToken=null, driveExpires=0, uploading=false;
function eventPrivate(e){return e?.extendedProperties?.private||{}}
const TRAVEL_PROP="mlhq.travel", BLOCK_PARENT="mlhq.blockParent", BLOCK_KIND="mlhq.blockKind", BLOCK_SERIES="mlhq.blockSeries";
const BUFFER_KINDS=["before","drive","arrival","after"];
const bufferId=k=>"travel"+k[0].toUpperCase()+k.slice(1);
const emptyTravel=()=>({alerts:{},before:0,beforeName:"Get ready",drive:0,arrival:0,arrivalName:"Parking & check-in",after:0,afterName:"Wind down",origin:"",reserve:false});
function readTravel(event){try{const stored=JSON.parse(eventPrivate(event)[TRAVEL_PROP]||"null");return stored&&typeof stored==="object"?{...emptyTravel(),...stored}:emptyTravel()}catch{return emptyTravel()}}
function travelPresent(t){return !!(t.before||t.drive||t.arrival||t.after)}
function travelValue(id){const value=$("#"+id).value;return value===""?0:Number(value)}
function readTravelForm(){
 const t={before:travelValue("travelBefore"),beforeName:$("#travelBeforeName").value.trim().slice(0,60)||"Get ready",drive:travelValue("travelDrive"),arrival:travelValue("travelArrival"),arrivalName:$("#travelArrivalName").value.trim().slice(0,60)||"Parking & check-in",after:travelValue("travelAfter"),afterName:$("#travelAfterName").value.trim().slice(0,60)||"Wind down",origin:$("#travelOrigin").value.trim().slice(0,180),reserve:$("#travelReserve").checked&&!$("#travelReserve").disabled};
 for(const n of [t.before,t.drive,t.arrival,t.after])if(!Number.isInteger(n)||n<0||n>720)throw new Error("Enter whole minutes from 0 to 720 for travel and buffers.");
 t.alerts={};
 for(const k of BUFFER_KINDS){
 const id=bufferId(k),method=$("#"+id+"Alert").value,raw=$("#"+id+"AlertMinutes").value;
 if(!t[k]||$("#"+id+"Alert").disabled||!method)continue;
 const minutes=raw===""?NaN:Number(raw);
 if(!["popup","email"].includes(method)||!Number.isInteger(minutes)||minutes<0||minutes>40320)throw new Error("Enter reminder minutes from 0 to 40320 for each selected buffer alert.");
 t.alerts[k]={method,minutes};
 }
 return t;
}
function initTravel(event){
 const t=readTravel(event);
 $("#travelBefore").value=String(t.before||"");$("#travelBeforeName").value=t.beforeName;
 $("#travelDrive").value=String(t.drive||"");$("#travelArrival").value=String(t.arrival||"");$("#travelArrivalName").value=t.arrivalName;
 $("#travelAfter").value=String(t.after||"");$("#travelAfterName").value=t.afterName;$("#travelOrigin").value=t.origin;$("#travelReserve").checked=!!t.reserve;
 for(const k of BUFFER_KINDS){const id=bufferId(k),r=t.alerts?.[k];$("#"+id+"Alert").value=r?.method||"";$("#"+id+"AlertMinutes").value=String(r?.minutes??0)}
 $("#travelDetails").open=travelPresent(t);updateTravelPreview();
}
function travelBlocks(start,end,t){
 const ms=60000,before=start.getTime()-(t.before+t.drive+t.arrival)*ms,depart=start.getTime()-(t.drive+t.arrival)*ms,arrive=start.getTime()-t.arrival*ms;
 return [{kind:"before",title:t.beforeName,start:new Date(before),end:new Date(depart),minutes:t.before},{kind:"drive",title:"Drive time",start:new Date(depart),end:new Date(arrive),minutes:t.drive},{kind:"arrival",title:t.arrivalName,start:new Date(arrive),end:start,minutes:t.arrival},{kind:"after",title:t.afterName,start:end,end:new Date(end.getTime()+t.after*ms),minutes:t.after}].filter(b=>b.minutes>0);
}
function travelClock(date){return date.toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}
function directionsUrl(destination,origin=""){if(!destination?.trim())return "";const u=new URL("https://www.google.com/maps/dir/");u.searchParams.set("api","1");u.searchParams.set("destination",destination.trim());u.searchParams.set("travelmode","driving");if(origin.trim())u.searchParams.set("origin",origin.trim());return u.href}
function renderTravelPlan(start,end,t){const blocks=travelBlocks(start,end,t);if(!blocks.length)return "";return blocks.map(b=>`<div class="travel-preview-row"><strong>${safe(b.title)}</strong><span>${safe(travelClock(b.start))} – ${safe(travelClock(b.end))} · ${b.minutes} min</span>${t.alerts?.[b.kind]?`<small>Alert: ${safe(reminderLabel(t.alerts[b.kind]).replace("At event start","At buffer start"))}</small>`:""}</div>`).join("")}
function updateTravelPreview(){
 const url=directionsUrl($("#eventLocation").value,$("#travelOrigin").value);$("#eventDirectionsLink").hidden=!url;if(url)$("#eventDirectionsLink").href=url;
 $("#travelFields").hidden=$("#eventAllDay").checked;
 const repeating=!editEvent&&$("#eventRepeat").value!==""&&$("#eventRepeat").value!=="none";$("#travelReserve").disabled=repeating||$("#eventAllDay").checked;$("#travelReserveNote").textContent=repeating?"For a new repeating series, travel plans are saved with the event. To reserve blocks or set buffer alerts, edit each occurrence separately.":"Alerts create linked Google Calendar entries even if you leave Reserve unchecked (shown as available instead of busy). Edit the original event to update them.";
 for(const k of BUFFER_KINDS){const id=bufferId(k),control=$("#"+id+"Alert"),minutes=$("#"+id+"AlertMinutes");
 control.disabled=repeating||$("#eventAllDay").checked||!(travelValue(id)>0);
 minutes.disabled=control.disabled||!control.value;
 $("#"+id+"AlertTiming").hidden=minutes.disabled;
 }
 if($("#eventAllDay").checked){$("#travelPreview").innerHTML="";return}
 try{const t=readTravelForm(),start=new Date($("#eventDate").value+"T"+$("#eventStart").value+":00"),end=new Date($("#eventEndDate").value+"T"+$("#eventEnd").value+":00");
 $("#travelPreview").innerHTML=Number.isFinite(start.getTime())&&Number.isFinite(end.getTime())&&end>start?renderTravelPlan(start,end,t):"";
 }catch(err){$("#travelPreview").textContent=err.message}
}
function eventTravelMarkup(event){
 if(!event.start?.dateTime||isTravelBlock(event))return "";const t=readTravel(event),url=directionsUrl(event.location,t.origin);
 const blocks=travelPresent(t)?travelBlocks(eventStart(event),eventEnd(event),t):[];
 const drive=blocks.find(b=>b.kind==="drive");
 return (blocks.length?`<small class="travel-summary">${safe(blocks.map(b=>b.title+" "+b.minutes+" min").join(" · "))}${drive?" · Leave "+safe(travelClock(drive.start))+" · Arrive "+safe(travelClock(drive.end)):""}</small>`:"")+(url?`<a class="event-directions" href="${safe(url)}" target="_blank" rel="noopener noreferrer">Get directions</a>`:"");
}
function eventCategory(e){return String(eventPrivate(e)[CATEGORY_PROP]||"")}
function readEventTasks(e){const props=eventPrivate(e),tasks=[];for(let i=0;i<MAX_TASKS;i++){try{const t=JSON.parse(props[TASK_PREFIX+i]||"null");if(t&&typeof t.title==="string")tasks.push({title:t.title,done:!!t.done})}catch{}}return tasks}
function taskProperties(tasks,existing){const props={};for(let i=0;i<MAX_TASKS;i++){if(tasks[i])props[TASK_PREFIX+i]=JSON.stringify(tasks[i]);else if(eventPrivate(existing)[TASK_PREFIX+i]!=null)props[TASK_PREFIX+i]=null}return props}
function savedCategories(){try{return JSON.parse(localStorage.getItem(CAT_KEY)||"[]").filter(x=>typeof x==="string")}catch{return []}}
function refreshCategories(){const categories=[...new Set([...savedCategories(),...calendarEvents.map(eventCategory)].filter(Boolean))].sort((a,b)=>a.localeCompare(b));$("#categorySuggestions").innerHTML=categories.map(c=>`<option value="${safe(c)}"></option>`).join("");localStorage.setItem(CAT_KEY,JSON.stringify(categories))}
function rememberCategory(category){if(!category)return;localStorage.setItem(CAT_KEY,JSON.stringify([...new Set([...savedCategories(),category])]))}
function renderEventTasks(){$("#eventTaskList").innerHTML=eventTasks.map((t,i)=>`<div class="detail-row"><input type="checkbox" data-task-check="${i}" aria-label="Complete ${safe(t.title)}" ${t.done?"checked":""}><span class="${t.done?"checked-task":""}">${safe(t.title)}</span><button type="button" class="text-button" data-task-remove="${i}" aria-label="Remove subtask">Remove</button></div>`).join("");$("#addEventTask").disabled=eventTasks.length>=MAX_TASKS;$("#taskProgress").textContent=eventTasks.length?`${eventTasks.filter(t=>t.done).length} of ${eventTasks.length} completed`:""}
function addEventTask(){const input=$("#eventTaskInput"),title=input.value.trim();if(!title||eventTasks.length>=MAX_TASKS)return;eventTasks.push({title:title.slice(0,120),done:false});input.value="";renderEventTasks()}
function reminderMode(){return $("#eventReminderMode").value}
function renderEventReminders(){const custom=reminderMode()==="custom";$("#customReminders").hidden=!custom;$("#eventReminderRows").innerHTML=(custom?eventReminders:[]).map((r,i)=>`<div class="detail-row reminder-row"><label class="sr-label">Method<select aria-label="Reminder method" data-reminder-method="${i}"><option value="popup" ${r.method==="popup"?"selected":""}>Notification</option><option value="email" ${r.method==="email"?"selected":""}>Email</option></select></label><label>Minutes before<input aria-label="Minutes before event" type="number" min="0" max="40320" step="1" data-reminder-minutes="${i}" value="${Number(r.minutes)}" ${custom?"required":""}></label><button type="button" class="text-button" data-reminder-remove="${i}">Remove</button></div>`).join("");$("#addReminderBtn").disabled=eventReminders.length>=5}
function getReminderResource(){const mode=reminderMode();if(mode==="default")return {useDefault:true};if(mode==="none")return {useDefault:false,overrides:[]};if(!eventReminders.length)throw new Error("Add at least one reminder or choose No reminders.");for(const r of eventReminders){if(!Number.isInteger(r.minutes)||r.minutes<0||r.minutes>40320)throw new Error("Reminder time must be between 0 and 40320 minutes.");}return {useDefault:false,overrides:eventReminders.map(r=>({method:r.method,minutes:r.minutes}))}}
function validAttachmentUrl(url){try{const u=new URL(url);return u.protocol==="https:"?u.href:""}catch{return ""}}
function renderEventAttachments(){$("#eventAttachmentList").innerHTML=eventAttachments.map((a,i)=>`<div class="detail-row"><span>📎</span>${validAttachmentUrl(a.fileUrl)?`<a href="${safe(validAttachmentUrl(a.fileUrl))}" target="_blank" rel="noopener noreferrer">${safe(a.title||"Attachment")}</a>`:`<span>${safe(a.title||"Attachment")}</span>`}<button type="button" class="text-button" data-attachment-remove="${i}">Remove</button></div>`).join("");$("#uploadAttachmentBtn").disabled=uploading||eventAttachments.length>=MAX_ATTACHMENTS}
function initEventDetails(event){
 $("#eventCategory").value=eventCategory(event);refreshCategories();eventTasks=readEventTasks(event);renderEventTasks();
 const reminders=event?.reminders;$("#eventReminderMode").value=reminders?.useDefault===false?(reminders.overrides?.length?"custom":"none"):"default";eventReminders=(reminders?.overrides||[]).map(r=>({method:r.method,minutes:r.minutes}));renderEventReminders();originalReminderResource=JSON.stringify(getReminderResource());
 initTravel(event);eventAttachments=(event?.attachments||[]).map(a=>({...a}));originalAttachments=eventAttachments.map(a=>a.fileUrl);attachmentsDirty=false;$("#attachmentStatus").textContent="";$("#eventAttachmentInput").value="";renderEventAttachments();
}
// GIS sets the global gapi token on every OAuth response, including Drive-only grants.
function restoreCalendarToken(){if(window.gapi?.client&&gapiReady)window.gapi.client.setToken(accessToken?{access_token:accessToken}:null)}
function calendarClient(){restoreCalendarToken();return window.gapi.client.calendar}
function requestDriveToken(){
 if(driveToken&&driveExpires>Date.now())return Promise.resolve(driveToken);
 return new Promise((resolve,reject)=>{
 if(!window.google?.accounts?.oauth2){reject(new Error("Google sign-in is still loading."));return}
 const c=window.google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:"https://www.googleapis.com/auth/drive.file",include_granted_scopes:false,callback:r=>{restoreCalendarToken();if(r.error||!r.access_token||!String(r.scope||"").split(" ").includes("https://www.googleapis.com/auth/drive.file")){reject(new Error("Drive file access was not granted."));return}driveToken=r.access_token;driveExpires=Date.now()+Number(r.expires_in||3600)*1000-60000;resolve(driveToken)},error_callback:()=>{restoreCalendarToken();reject(new Error("Google Drive sign-in was closed. Try again."))}});
 c.requestAccessToken({prompt:"select_account"});
 });
}
async function uploadDriveFile(file,token){
 const boundary="myLifeHQ"+crypto.randomUUID().replace(/-/g,"");
 const body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,JSON.stringify({name:file.name}),`\r\n--${boundary}\r\nContent-Type: ${file.type||"application/octet-stream"}\r\n\r\n`,file,`\r\n--${boundary}--\r\n`]);
 const response=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/related; boundary="+boundary},body});
 const result=await response.json();if(!response.ok){if(response.status===401){driveToken=null;driveExpires=0}throw new Error(result.error?.message||"File upload failed.")}
 if(!result.id)throw new Error("Drive returned no file ID.");
 return {fileUrl:result.webViewLink||"https://drive.google.com/open?id="+encodeURIComponent(result.id),title:result.name||file.name,mimeType:result.mimeType||file.type||"application/octet-stream"};
}
async function uploadSelectedFiles(){
 if(uploading||$("#saveEventBtn").disabled)return;
 const files=Array.from($("#eventAttachmentInput").files||[]);if(!files.length){$("#attachmentStatus").textContent="Choose a file first.";return}
 if(files.length+eventAttachments.length>MAX_ATTACHMENTS){$("#attachmentStatus").textContent="Google Calendar permits up to 25 attachments per event.";return}
 if(files.some(f=>f.size>5*1024*1024)){ $("#attachmentStatus").textContent="Each file must be 5 MB or smaller.";return }
 uploading=true;setEventBusy(true);renderEventAttachments();$("#attachmentStatus").textContent="Connecting to Google Drive…";
 let uploaded=0;
 try{const token=await requestDriveToken();for(const file of files){$("#attachmentStatus").textContent="Uploading "+file.name+"…";eventAttachments.push(await uploadDriveFile(file,token));attachmentsDirty=true;uploaded++;renderEventAttachments()}$("#eventAttachmentInput").value="";$("#attachmentStatus").textContent="Uploaded to Drive. Save the event to attach the file(s)."}
 catch(err){$("#attachmentStatus").textContent=(uploaded?uploaded+" file(s) uploaded. ":"")+err.message;$("#eventAttachmentInput").value=""}
 finally{restoreCalendarToken();uploading=false;setEventBusy(false);renderEventAttachments()}
}
function appendEventMetadata(resource,existing){
 const category=$("#eventCategory").value.trim().slice(0,80),props=taskProperties(eventTasks,existing);
 if(!existing&&taskSchedulePendingId)props[TASK_LINK_PROP]=taskSchedulePendingId;
 if(category)props[CATEGORY_PROP]=category;else if(eventCategory(existing))props[CATEGORY_PROP]=null;
 const travel=$("#eventAllDay").checked?emptyTravel():readTravelForm();const serialized=JSON.stringify(travel);if(new Blob([serialized]).size>1024)throw new Error("Shorten your buffer names or starting address.");if(travelPresent(travel)||travel.origin)props[TRAVEL_PROP]=serialized;else if(eventPrivate(existing)[TRAVEL_PROP])props[TRAVEL_PROP]=null;
 if(Object.keys(props).length)resource.extendedProperties={private:props};
 const reminders=getReminderResource();if(!existing||JSON.stringify(reminders)!==originalReminderResource)resource.reminders=reminders;
}
function attachmentPayload(a){return {fileUrl:a.fileUrl,...(a.title?{title:a.title}:{}),...(a.mimeType?{mimeType:a.mimeType}:{})}}
async function mergeAttachments(existing){
 if(!existing)return eventAttachments.map(attachmentPayload);
 const current=(await calendarClient().events.get({calendarId:eventCalendarId(existing),eventId:existing.id})).result.attachments||[];
 const kept=new Set(eventAttachments.map(a=>a.fileUrl)),removed=new Set(originalAttachments.filter(url=>!kept.has(url)));
 const latest=current.filter(a=>!removed.has(a.fileUrl)),urls=new Set(latest.map(a=>a.fileUrl));
 return [...latest,...eventAttachments.filter(a=>!originalAttachments.includes(a.fileUrl)&&!urls.has(a.fileUrl))].map(attachmentPayload);
}
function isTravelBlock(e){return !!eventPrivate(e)[BLOCK_PARENT]&&!!eventPrivate(e)[BLOCK_KIND]}
async function listTravelBlocks(calendarId,key,value){
 let items=[],pageToken;
 do{const response=await calendarClient().events.list({calendarId,privateExtendedProperty:key+"="+value,maxResults:250,showDeleted:false,singleEvents:false,...(pageToken?{pageToken}:{})});
 items.push(...(response.result.items||[]).filter(e=>e.status!=="cancelled"&&eventPrivate(e)[key]===value&&isTravelBlock(e)));pageToken=response.result.nextPageToken}while(pageToken);
 return items;
}
async function syncTravelBlocks(calendarId,parent,plan){
 if(!parent?.id)throw new Error("Google did not return the event ID.");
 const existing=await listTravelBlocks(calendarId,BLOCK_PARENT,parent.id);
 const desired=parent.start?.dateTime?travelBlocks(eventStart(parent),eventEnd(parent),plan).filter(b=>plan.reserve||plan.alerts?.[b.kind]):[];
 const desiredKinds=new Set(desired.map(b=>b.kind));
 for(const b of desired){
 const props={[BLOCK_PARENT]:parent.id,[BLOCK_KIND]:b.kind};if(parent.recurringEventId)props[BLOCK_SERIES]=parent.recurringEventId;if(eventCategory(parent))props[CATEGORY_PROP]=eventCategory(parent);
 const resource={summary:b.title+(b.kind==="drive"?" · "+(parent.summary||"Event"):""),description:"Linked to "+(parent.summary||"Event")+" (managed by My Life HQ).",start:{dateTime:b.start.toISOString()},end:{dateTime:b.end.toISOString()},transparency:plan.reserve?"opaque":"transparent",reminders:{useDefault:false,overrides:plan.alerts?.[b.kind]?[plan.alerts[b.kind]]:[]},extendedProperties:{private:props}};
 if(b.kind==="drive")resource.location=parent.location||"";
 const matches=existing.filter(e=>eventPrivate(e)[BLOCK_KIND]===b.kind);
 if(matches.length){if(!eventCategory(parent)&&eventCategory(matches[0]))props[CATEGORY_PROP]=null;await calendarClient().events.patch({calendarId,eventId:matches[0].id,resource});for(const duplicate of matches.slice(1))await calendarClient().events.delete({calendarId,eventId:duplicate.id,sendUpdates:"none"})}
 else await calendarClient().events.insert({calendarId,resource});
 }
 for(const old of existing)if(!desiredKinds.has(eventPrivate(old)[BLOCK_KIND]))await calendarClient().events.delete({calendarId,eventId:old.id,sendUpdates:"none"});
}
async function removeRelatedTravelBlocks(calendarId,event,series){
 const linked=await listTravelBlocks(calendarId,series?BLOCK_SERIES:BLOCK_PARENT,series?event.recurringEventId:event.id);
 for(const item of linked)await calendarClient().events.delete({calendarId,eventId:item.id,sendUpdates:"none"});
}
function canEdit(e){return !isTravelBlock(e)&&!!e.id && !e.locked && (!e.eventType||e.eventType==="default") && (e.organizer?.self!==false||e.guestsCanModify===true)}
let detailEvent=null,detailVersion=0,detailBusy=false;
function reminderLabel(r){const n=Number(r.minutes),unit=n===0?"At event start":n%1440===0?n/1440+" day"+(n===1440?"":"s")+" before":n%60===0?n/60+" hour"+(n===60?"":"s")+" before":n+" min before";return (r.method==="email"?"Email":"Notification")+" · "+unit}
function detailsTime(e){if(e.start.date){const end=displayEnd(e);return e.start.date===end?new Date(e.start.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"})+" · All day":e.start.date+" – "+end+" · All day"}return travelClock(eventStart(e))+" – "+travelClock(eventEnd(e))}
function renderEventDetails(e){
 if(!e)return;const tasks=readEventTasks(e),done=tasks.filter(t=>t.done).length,reminders=e.reminders,travel=readTravel(e),maps=directionsUrl(e.location,travel.origin),canCheck=canEdit(e)&&!detailBusy;
 $("#eventDetailsTitle").textContent=e.summary||"(No title)";
 $("#detailsEditBtn").hidden=!canEdit(e);$("#detailsDuplicateBtn").hidden=isTravelBlock(e)||!e.start||!!e.eventType&&e.eventType!=="default";
 $("#detailsEditBtn").disabled=detailBusy;$("#detailsDuplicateBtn").disabled=detailBusy;
 $("#eventDetailsContent").innerHTML=`<p class="details-date">${safe(detailsTime(e))}</p><p class="details-meta">${safe(calendarName(e))}${eventCategory(e)?" · "+safe(eventCategory(e)):""}${e.recurringEventId?" · Repeating event":""}</p>${isTravelBlock(e)?'<p class="fine-print">This is a linked travel or buffer event. Edit the original event to change the block.</p>':""}
 ${conflictDetailsMarkup(e)}
 ${linkedTaskControl(e,true)}
 ${e.location?`<section><h3>Location</h3><p>${safe(e.location)}</p>${maps?`<a href="${safe(maps)}" target="_blank" rel="noopener noreferrer" class="event-directions">Get directions in Google Maps</a>`:""}</section>`:""}
 ${e.description?`<section><h3>Notes</h3><p class="details-notes">${safe(e.description)}</p></section>`:""}
 <section><h3>Subtasks <span class="details-count">${done}/${tasks.length} complete</span></h3>${tasks.length?`<div class="details-progress"><span style="width:${Math.round(done/tasks.length*100)}%"></span></div><div class="details-task-list">${tasks.map((t,i)=>`<label class="details-task"><input type="checkbox" data-detail-task="${i}" ${t.done?"checked":""} ${canCheck?"":"disabled"}><span class="${t.done?"checked-task":""}">${safe(t.title)}</span></label>`).join("")}</div>`:'<p class="fine-print">No subtasks. Add them by editing the event.</p>'}${tasks.length&&!canEdit(e)?'<p class="fine-print">The checklist is read-only for this event.</p>':""}</section>
 <section><h3>Reminders</h3>${reminders?.useDefault!==false?'<p>Calendar default reminders</p>':reminders.overrides?.length?`<ul>${reminders.overrides.map(r=>`<li>${safe(reminderLabel(r))}</li>`).join("")}</ul>`:'<p>No reminders</p>'}</section>
 ${travelPresent(travel)&&e.start.dateTime?`<section><h3>Travel &amp; buffers</h3>${renderTravelPlan(eventStart(e),eventEnd(e),travel)}${travel.origin?`<p class="fine-print">Starting address: ${safe(travel.origin)}</p>`:""}<p class="fine-print">${travel.reserve?"Reserved as calendar blocks":Object.keys(travel.alerts||{}).length?"Linked reminder entries (available time)":"Planning only"}</p></section>`:""}
 <section><h3>Attachments</h3>${e.attachments?.length?`<ul>${e.attachments.map(a=>`<li>${validAttachmentUrl(a.fileUrl)?`<a href="${safe(validAttachmentUrl(a.fileUrl))}" target="_blank" rel="noopener noreferrer">${safe(a.title||"Attachment")}</a>`:safe(a.title||"Attachment")}</li>`).join("")}</ul>`:'<p class="fine-print">No attachments</p>'}</section>`;
}
function replaceCalendarEvent(updated,original){const merged={...original,...updated,_calendarId:eventCalendarId(original),_calendarName:calendarName(original)};const index=calendarEvents.findIndex(e=>eventKey(e)===eventKey(original));if(index>=0){calendarEvents[index]=merged;rebuildVisibleConflicts()}syncCalendarTaskEvent(merged);return merged}
async function openEventDetails(event){
 if(!event||!accessToken)return;
 detailEvent=event;const version=++detailVersion;detailBusy=true;$("#eventDetailsStatus").textContent="Refreshing details…";renderEventDetails(event);$("#eventDetailsDialog").showModal();
 try{const response=await calendarClient().events.get({calendarId:eventCalendarId(event),eventId:event.id});if(version!==detailVersion)return;if(response.result?.id&&response.result?.start)detailEvent=replaceCalendarEvent(response.result,event);$("#eventDetailsStatus").textContent=""}
 catch(err){if(version!==detailVersion)return;$("#eventDetailsStatus").textContent="Could not refresh details; showing the last loaded event. "+googleErrorText(err)}
 finally{if(version===detailVersion){detailBusy=false;renderEventDetails(detailEvent)}}
}
function closeEventDetails(){detailVersion++;detailEvent=null;detailBusy=false;$("#eventDetailsDialog").close()}
async function changeDetailTask(index,done){
 const event=detailEvent;if(!event||detailBusy||!canEdit(event)||!accessToken)return;
 const tasks=readEventTasks(event);if(!tasks[index])return;
 const version=detailVersion;detailBusy=true;tasks[index]={...tasks[index],done};$("#eventDetailsStatus").textContent="Saving checklist…";renderEventDetails(event);
 // Only patch the changed task, not the event or its other custom fields.
 try{const keys=Array.from({length:MAX_TASKS},(_,i)=>TASK_PREFIX+i).filter(key=>{try{return typeof JSON.parse(eventPrivate(event)[key]||"null")?.title==="string"}catch{return false}});const key=keys[index],updated=JSON.stringify(tasks[index]),resource={extendedProperties:{private:{[key]:updated}}};
 const response=await calendarClient().events.patch({calendarId:eventCalendarId(event),eventId:event.id,resource});
 const returned=response.result?.id?response.result:null;
 const fallback={extendedProperties:{...event.extendedProperties,private:{...eventPrivate(event),[key]:updated}}};
 const merged=replaceCalendarEvent(returned||fallback,event);if(version!==detailVersion)return;detailEvent=merged;$("#eventDetailsStatus").textContent="Checklist saved.";if(eventsLoaded)renderCalendar()}
 catch(err){if(version!==detailVersion)return;$("#eventDetailsStatus").textContent="Could not save the checklist. Try again. "+googleErrorText(err)}
 finally{if(version===detailVersion){detailBusy=false;renderEventDetails(detailEvent)}}
}
$("#closeEventDetailsBtn").addEventListener("click",closeEventDetails);
$("#eventDetailsDialog").addEventListener("cancel",e=>{e.preventDefault();closeEventDetails()});
$("#eventDetailsContent").addEventListener("change",e=>{if(e.target.matches("[data-detail-task]"))changeDetailTask(Number(e.target.dataset.detailTask),e.target.checked)});
$("#detailsEditBtn").addEventListener("click",()=>{const event=detailEvent;if(event&&!detailBusy){closeEventDetails();openEventDialog(selectedDate,event)}});
$("#detailsDuplicateBtn").addEventListener("click",()=>{const event=detailEvent;if(event&&!detailBusy){closeEventDetails();duplicateEvent(event)}});
// Visual warnings for overlaps already present in the currently loaded calendar range.
let visibleConflictIndex=new Map();
function conflictEligible(e){return e?.id&&e.start&&e.status!=="cancelled"&&!e.attendees?.some(a=>a.self&&a.responseStatus==="declined")&&(e.transparency!=="transparent"||isTravelBlock(e))&&eventEnd(e)>eventStart(e)}
function conflictParentKey(e){const parent=eventPrivate(e)[BLOCK_PARENT];return parent?JSON.stringify([eventCalendarId(e),parent]):eventKey(e)}
function buildVisibleConflicts(events){
 const index=new Map(),lookup=new Map(events.map(e=>[eventKey(e),e])),sorted=events.filter(conflictEligible).sort((a,b)=>eventStart(a)-eventStart(b));
 function record(source,other,via){
 const key=eventKey(source),entries=index.get(key)||[];
 if(!entries.some(x=>eventKey(x.event)===eventKey(other)&&x.via===via)){entries.push({event:other,via});index.set(key,entries)}
 }
 function add(a,b){record(a,b,"");const parent=lookup.get(conflictParentKey(a));if(parent&&eventKey(parent)!==eventKey(a))record(parent,b,a.summary||"Linked buffer")}
 for(let i=0;i<sorted.length;i++){const a=sorted[i],aEnd=eventEnd(a);
 for(let j=i+1;j<sorted.length;j++){const b=sorted[j];if(eventStart(b)>=aEnd)break;
 if(eventKey(a)===eventKey(b)||conflictParentKey(a)===conflictParentKey(b))continue;
 if(eventStart(a)<eventEnd(b)){add(a,b);add(b,a)}
 }}
 return index;
}
function rebuildVisibleConflicts(){visibleConflictIndex=buildVisibleConflicts(calendarEvents)}
function eventConflicts(e){return visibleConflictIndex.get(eventKey(e))||[]}
function conflictClass(e){return eventConflicts(e).length?" has-schedule-conflict":""}
function conflictIcon(e){return eventConflicts(e).length?'<span class="conflict-icon" aria-label="Scheduling conflict" title="Scheduling conflict">⚠ </span>':""}
function conflictDetailsMarkup(e){
 const conflicts=eventConflicts(e);if(!conflicts.length)return "";
 return `<section class="conflict-details"><h3>⚠ Scheduling conflicts</h3><ul>${conflicts.map(({event,via})=>`<li>${safe(event.summary||"(No title)")} · ${safe(detailsTime(event))}${via?" · overlaps "+safe(via):""}</li>`).join("")}</ul><p class="fine-print">Based on events loaded in this calendar view.</p></section>`;
}
function updateConflictSummary(){
 const [start,end]=viewBounds(),visible=calendarEvents.filter(e=>matchesCategory(e)&&e.start&&eventStart(e)<end&&eventEnd(e)>start&&(calendarMode==="day"||!isTravelBlock(e))&&eventConflicts(e).length);
 const count=new Set(visible.map(eventKey)).size,el=$("#visibleConflictSummary");
 el.hidden=!count;
 el.textContent=count?count+" "+(count===1?"event has":"events have")+" a scheduling conflict in this view. Tap an event marked ⚠ for details.":"";
}
function eventMarkup(e){return `<div class="agenda-event colored-event${isTravelBlock(e)?" buffer-entry":""}${conflictClass(e)}${linkedTaskClass(e)}" data-details-event="${safe(eventKey(e))}"${colorStyle(e)}><time>${safe(eventTime(e))}</time><div class="event-details"><button type="button" class="event-title-button" data-details-event="${safe(eventKey(e))}">${conflictIcon(e)}${safe(e.summary||"(No title)")}</button>${linkedTaskControl(e)}${eventConflicts(e).length?`<small class="conflict-note">Overlapping event${eventConflicts(e).length>1?"s":""}</small>`:""}${isTravelBlock(e)?'<small>Linked travel/buffer block · Edit the original event to change it</small>':""}${e.recurringEventId?'<small class="repeat-note">↻ Repeats</small>':""}${calendars.length>1?`<small>${safe(calendarName(e))}</small>`:""}${eventCategory(e)?`<small class="event-category">${safe(eventCategory(e))}</small>`:""}${readEventTasks(e).length?`<small>Checklist: ${readEventTasks(e).filter(t=>t.done).length}/${readEventTasks(e).length} complete</small>`:""}${e.attachments?.length?`<small>📎 ${e.attachments.length} attachment(s)</small>`:""}${e.location?`<small>${safe(e.location)}</small>`:""}${e.description?`<small>${safe(e.description)}</small>`:""}${eventTravelMarkup(e)}</div>${canEdit(e)?`<button type="button" class="text-button event-edit" data-edit-event="${safe(eventKey(e))}" aria-label="Edit ${safe(e.summary||"event")}">Edit</button>`:""}${!isTravelBlock(e)&&e.start&&(!e.eventType||e.eventType==="default")?`<button type="button" class="text-button event-edit" data-duplicate-event="${safe(eventKey(e))}">Duplicate</button>`:""}</div>`}
function monthAgenda(){
 const first=monthStart(calendarCursor),end=new Date(first.getFullYear(),first.getMonth()+1,1),today=new Date();today.setHours(0,0,0,0);
 const current=first<=today&&today<end, start=current&&!monthShowAll?today:first;
 let groups="",count=0;
 for(let d=new Date(start);d<end;d=shiftDate(d,1)){const events=viewEventsForDay(d,"month");if(!events.length)continue;count+=events.length;groups+=`<section class="agenda-day"><div class="agenda-day-heading"><strong>${d.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})}</strong></div><div class="agenda-events">${events.map(eventMarkup).join("")}</div></section>`}
 return `<div class="month-agenda"><div class="month-agenda-title"><h3>${current&&!monthShowAll?"Remaining events":"All events"} · ${first.toLocaleDateString(undefined,{month:"long"})}</h3>${current?`<button class="text-button" type="button" id="monthAgendaToggle">${monthShowAll?"Show remaining":"Show all month"}</button>`:""}</div>${count?groups:'<p class="calendar-empty-day">No events in this date range.</p>'}</div>`;
}
function renderMonth(){const first=monthStart(calendarCursor),gridStart=startOfWeek(first),today=dateKey(new Date()),selected=dateKey(selectedDate);let cells="";for(let i=0;i<42;i++){const d=shiftDate(gridStart,i),key=dateKey(d),ev=viewEventsForDay(d,"month");cells+=`<button class="month-cell ${d.getMonth()!==calendarCursor.getMonth()?"outside":""} ${key===selected?"selected":""} ${key===today?"today":""}" data-select-date="${key}"><span class="cell-number">${d.getDate()}${ev.some(x=>eventConflicts(x).length)?`<span class="conflict-icon" title="Scheduling conflict" aria-label="Scheduling conflict"> ⚠</span>`:""}</span><span class="cell-events">${ev.slice(0,2).map(e=>`<span class="calendar-event-chip colored-chip${isTravelBlock(e)?" buffer-entry":""}${conflictClass(e)}${linkedTaskClass(e)}" data-details-event="${safe(eventKey(e))}"${colorStyle(e)}>${conflictIcon(e)}${linkedTaskIcon(e)}${safe(e.summary||"(No title)")}</span>`).join("")}${ev.length>2?`<small>+${ev.length-2} more</small>`:""}</span></button>`}const agenda=viewEventsForDay(selectedDate,"month");$("#calendarGrid").innerHTML=`<div class="calendar-weekdays">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=>`<span>${x}</span>`).join("")}</div><div class="month-cells">${cells}</div><div class="selected-day-agenda"><div class="selected-agenda-heading"><strong>${selectedDate.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</strong><button class="text-button" id="addSelectedDayEvent">＋ Add event</button></div>${agenda.length?`<div class="agenda-events">${agenda.map(eventMarkup).join("")}</div>`:`<p class="calendar-empty-day">No events scheduled for this date.</p>`}</div>${monthAgenda()}`;$("#addSelectedDayEvent").addEventListener("click",()=>openEventDialog(selectedDate))}
function renderAgenda(mode){const start=mode==="week"?startOfWeek(calendarCursor):new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),calendarCursor.getDate());const count=mode==="week"?7:1;let html="";for(let i=0;i<count;i++){const d=shiftDate(start,i),ev=viewEventsForDay(d,mode);html+=`<section class="agenda-day ${dateKey(d)===dateKey(new Date())?"today":""}"><div class="agenda-day-heading"><strong>${d.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})}</strong><button class="text-button" data-add-date="${dateKey(d)}">＋ Add</button></div>${ev.length?`<div class="agenda-events">${ev.map(eventMarkup).join("")}</div>`:`<p class="calendar-empty-day">No events scheduled.</p>`}</section>`}$("#calendarGrid").innerHTML=`<div class="agenda-view">${html}</div>`;$$("[data-add-date]").forEach(b=>b.addEventListener("click",()=>openEventDialog(new Date(b.dataset.addDate+"T12:00:00"))))}
// Wall-clock minutes on a local calendar day. Clip overnight events to each day's bounds.
function minuteOfDay(d){return d.getHours()*60+d.getMinutes()+d.getSeconds()/60}
function timedSegments(day,events){
 const start=new Date(day.getFullYear(),day.getMonth(),day.getDate()),end=shiftDate(start,1);
 const items=events.filter(e=>!e.start.date).map(e=>{
 const a=eventStart(e),b=eventEnd(e),top=a<=start?0:minuteOfDay(a),bottom=b>=end?1440:minuteOfDay(b);
 const visualTop=Math.max(0,Math.min(1439,top)),visualEnd=Math.min(1440,Math.max(bottom,visualTop+20));
 return {event:e,top:visualTop,end:visualEnd,actualTop:top,actualEnd:bottom,lane:0,lanes:1};
 }).filter(x=>Number.isFinite(x.top)&&Number.isFinite(x.end)).sort((a,b)=>a.top-b.top||b.end-a.end);
 let group=[],laneEnds=[],groupEnd=-1;
 function finish(){for(const x of group)x.lanes=laneEnds.length;group=[];laneEnds=[];groupEnd=-1}
 for(const x of items){if(x.top>=groupEnd)finish();let lane=laneEnds.findIndex(t=>t<=x.top);if(lane<0)lane=laneEnds.length;laneEnds[lane]=x.end;x.lane=lane;group.push(x);groupEnd=Math.max(groupEnd,x.end)}
 finish();return items;
}
function timelineClock(d){return d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}
function timelineSlotMarkup(x){const e=x.event,clr=EVENT_COLORS[String(e.colorId||"")]||"#9b7752",time=timelineClock(eventStart(e))+" – "+timelineClock(eventEnd(e));
 return `<button type="button" class="timeline-event${isTravelBlock(e)?" buffer-entry":""}${conflictClass(e)}${linkedTaskClass(e)}" data-details-event="${safe(eventKey(e))}" aria-label="${safe((e.summary||"Untitled event")+", "+time)}" title="${safe((e.summary||"Untitled event")+" · "+time)}" style="--event-color:${clr};top:${x.top/14.4}%;height:${(x.end-x.top)/14.4}%;left:${x.lane*100/x.lanes}%;width:${100/x.lanes}%"><strong>${conflictIcon(e)}${linkedTaskIcon(e)}${safe(e.summary||"(No title)")}</strong><small>${safe(time)}</small></button>`;
}
function updateNowLine(now=new Date()){
 const key=dateKey(now),top=minuteOfDay(now)/14.4;
 for(const line of $$("[data-now-date]")){line.hidden=line.dataset.nowDate!==key;line.style.top=top+"%";line.querySelector("span").textContent=timelineClock(now)}
 const jump=$("#timelineNow");if(jump?.dataset?.dates)jump.hidden=!jump.dataset.dates.split(",").includes(key);
}
function positionTimeline(forceNow=false){
 const sc=$("#timelineScroll");if(!sc?.clientHeight)return;
 const columns=$$(".timeline-column"),now=new Date(),today=columns.find(c=>c.dataset.timelineDate===dateKey(now)),selected=columns.find(c=>c.dataset.timelineDate===dateKey(selectedDate));
 if(forceNow&&!today)return;
 const column=forceNow?today:selected||today||columns[0];if(!column)return;
 const first=column.querySelector(".timeline-event");
 const minutes=column===today?minuteOfDay(now):first?parseFloat(first.style.top)*14.4:8*60;
 sc.scrollTop=Math.max(0,minutes-110);
 if(sc.scrollWidth>sc.clientWidth){const offset=column.getBoundingClientRect().left-sc.getBoundingClientRect().left+sc.scrollLeft;sc.scrollLeft=Math.max(0,offset-48)}
 sc.dataset.positioned="yes";
}
function renderTimeline(mode){
 const start=mode==="week"?startOfWeek(calendarCursor):new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),calendarCursor.getDate()),days=Array.from({length:mode==="week"?7:1},(_,i)=>shiftDate(start,i)),today=dateKey(new Date()),key=mode+":"+dateKey(start);
 const old=$("#timelineScroll"),same=old?.dataset?.range===key,scrollTop=old?.scrollTop||0,scrollLeft=old?.scrollLeft||0,positioned=old?.dataset?.positioned;
 const dayData=days.map(d=>({d,events:viewEventsForDay(d,mode)}));
 const heads=dayData.map(({d})=>`<div class="timeline-day-head ${dateKey(d)===today?"current-day":""}">${mode==="week"?`<button type="button" class="timeline-day-label" data-timeline-day="${dateKey(d)}" aria-label="Open ${safe(d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}))}">${safe(d.toLocaleDateString(undefined,{weekday:"short"}))} <strong>${d.getDate()}</strong></button>`:`<span class="timeline-day-label">${safe(d.toLocaleDateString(undefined,{weekday:"short"}))} <strong>${d.getDate()}</strong></span>`}<button type="button" class="timeline-add" data-timeline-add="${dateKey(d)}" aria-label="Add event on ${safe(d.toLocaleDateString())}">＋</button></div>`).join("");
 const allDay=dayData.map(({events})=>`<div class="timeline-all-day">${events.filter(e=>e.start.date).map(e=>`<button type="button" class="timeline-all-event colored-chip${conflictClass(e)}${linkedTaskClass(e)}" data-details-event="${safe(eventKey(e))}"${colorStyle(e)}>${conflictIcon(e)}${safe(e.summary||"(No title)")}</button>`).join("")}</div>`).join("");
 const hours=Array.from({length:24},(_,i)=>`<span style="top:${i/24*100}%">${i===0?"12 AM":i===12?"12 PM":i%12+(i<12?" AM":" PM")}</span>`).join("");
 const cols=dayData.map(({d,events})=>`<div class="timeline-column ${dateKey(d)===today?"current-day":""}" data-timeline-date="${dateKey(d)}">${timedSegments(d,events).map(timelineSlotMarkup).join("")}<div class="timeline-now-line" data-now-date="${dateKey(d)}" hidden><span></span></div></div>`).join("");
 $("#calendarGrid").innerHTML=`<div class="timeline-controls"><button type="button" class="text-button" id="scheduleLayoutToggle">List view</button><button type="button" class="text-button" id="timelineNow" data-dates="${days.map(dateKey).join(",")}" ${days.some(d=>dateKey(d)===today)?"":"hidden"}>Jump to now</button></div><div class="timeline-scroll" id="timelineScroll" data-range="${key}" tabindex="0" aria-label="${mode==="week"?"Weekly":"Daily"} calendar, scroll to see hours"><div class="timeline-board ${mode==="week"?"week-board":"day-board"}" style="--days:${days.length}"><div class="timeline-sticky"><div class="timeline-grid timeline-head"><div class="timeline-gutter"></div>${heads}</div><div class="timeline-grid timeline-allday-row"><div class="timeline-gutter">All day</div>${allDay}</div></div><div class="timeline-grid timeline-hours"><div class="timeline-gutter timeline-hour-labels">${hours}</div>${cols}</div></div></div>${mode==="week"?'<p class="timeline-hint">Swipe across to see the whole week. Scroll down for later hours.</p>':""}`;
 updateNowLine();const sc=$("#timelineScroll");if(same&&positioned){sc.scrollTop=scrollTop;sc.scrollLeft=scrollLeft;sc.dataset.positioned="yes"}else positionTimeline();
}
function renderSchedule(mode){
 if(scheduleLayout==="grid"){renderTimeline(mode);return}
 renderAgenda(mode);$("#calendarGrid").insertAdjacentHTML("afterbegin",'<div class="timeline-controls"><button type="button" class="text-button" id="scheduleLayoutToggle">Hourly calendar</button></div>');
}
setInterval(updateNowLine,30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)updateNowLine()});
function renderCalendar(){if(!accessToken)return;rebuildVisibleConflicts();updateConflictSummary();if(searchRange){renderSearch();return}const title=$("#calendarRangeTitle");if(calendarMode==="month"){title.textContent=calendarCursor.toLocaleDateString(undefined,{month:"long",year:"numeric"});renderMonth()}else if(calendarMode==="week"){const s=startOfWeek(calendarCursor),e=shiftDate(s,6);title.textContent=`${s.toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${e.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}`;renderSchedule("week")}else{title.textContent=calendarCursor.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});renderSchedule("day")}}
async function fetchCalendarEvents(){
 if(!accessToken||!gapiReady)return;
 const request=++calendarRequest, token=accessToken, grid=$("#calendarGrid");
 eventsLoaded=false;$("#visibleConflictSummary").hidden=true;grid.innerHTML='<p class="calendar-loading">Loading your calendar…</p>';
 try{
 let start,end;
 if(searchRange){[start,end]=viewBounds()}else if(calendarMode==="month"){start=startOfWeek(monthStart(calendarCursor));end=shiftDate(start,42)}
 else if(calendarMode==="week"){start=startOfWeek(calendarCursor);end=shiftDate(start,7)}
 else{start=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),calendarCursor.getDate());end=shiftDate(start,1)}
 let items=[];
 for(const calendar of chosenCalendars()){let pageToken;do{const response=await calendarClient().events.list({calendarId:calendar.id,timeMin:start.toISOString(),timeMax:end.toISOString(),maxResults:250,orderBy:"startTime",singleEvents:true,...(searchRange?.query?{q:searchRange.query}:{}),...(pageToken?{pageToken}:{})});if(request!==calendarRequest||accessToken!==token)return;items.push(...(response.result.items||[]).filter(e=>e.start&&e.status!=="cancelled").map(e=>({...e,_calendarId:calendar.id,_calendarName:calendar.name})));pageToken=response.result.nextPageToken}while(pageToken)}
 calendarEvents=items;eventsLoaded=true;refreshCategories();updateCategoryFilter();setCalendarStatus("Connected to Google Calendar.",true);renderCalendar();queueNotificationSync();if(localStorage.getItem(VIEW_KEY)==="tasks")loadCalendarTasks();
 }catch(err){if(request!==calendarRequest||accessToken!==token)return;const detail=googleErrorText(err);const unauthorized=Number(err?.status||err?.result?.error?.code)===401;if(unauthorized){accessToken=null;localStorage.removeItem(GOOGLE_SESSION_KEY);window.gapi.client.setToken(null)}grid.innerHTML=`<p class="calendar-error">${safe(detail)}. ${unauthorized?"Reconnect Google Calendar.":"Try refreshing your calendar."}</p>`;setCalendarStatus(`Calendar load failed: ${detail}`,!unauthorized)}
}
function syncTimeFields(){const allDay=$("#eventAllDay").checked;$("#eventTimeFields").hidden=allDay;$("#eventStart").required=!allDay;$("#eventEnd").required=!allDay}
function localTime(value){const d=new Date(value);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}
function formTimes(){return {date:$("#eventDate").value,endDate:$("#eventEndDate").value,allDay:$("#eventAllDay").checked,start:$("#eventStart").value,end:$("#eventEnd").value}}
function syncRepeatFields(){
 const repeating=$("#eventRepeat").value!=="none";
 $("#repeatOptions").hidden=!repeating;
 $("#repeatCountWrap").hidden=!repeating||$("#repeatEnd").value!=="count";
 $("#eventRepeatCount").required=repeating&&$("#repeatEnd").value==="count";
}
function recurrenceRule(){
 const freq=$("#eventRepeat").value;
 const frequencies={daily:"DAILY",weekly:"WEEKLY",monthly:"MONTHLY",yearly:"YEARLY",weekdays:"WEEKLY",biweekly:"WEEKLY"};
 if(!Object.hasOwn(frequencies,freq))return null;
 let rule="RRULE:FREQ="+frequencies[freq];
 if(freq==="biweekly")rule+=";INTERVAL=2";
 if(freq==="weekdays")rule+=";BYDAY=MO,TU,WE,TH,FR";
 if($("#repeatEnd").value==="count"){const count=Number($("#eventRepeatCount").value);if(!Number.isInteger(count)||count<2||count>999)throw new Error("Choose a repeat count between 2 and 999.");rule+=";COUNT="+count}
 return rule;
}
function canDelete(event){return canEdit(event)&&event.organizer?.self!==false}
// Check against live Google Calendar data, not the currently displayed month/filter.
let scheduleCheckVersion=0;
function clearScheduleCheck(){scheduleCheckVersion++;$("#scheduleCheckStatus").textContent="";$("#scheduleConflictList").innerHTML=""}
function formSchedule(t=formTimes(),plan=t.allDay?emptyTravel():readTravelForm()){
 const start=new Date(t.date+"T"+(t.allDay?"00:00":t.start)+":00"),end=t.allDay?shiftDate(new Date(t.endDate+"T00:00:00"),1):new Date(t.endDate+"T"+t.end+":00");
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)throw new Error("Choose a valid start and end time first.");
 return [{title:"Main event",start,end},...(!t.allDay?travelBlocks(start,end,plan):[])];
}
function conflictCalendars(destination){return [...new Set([destination,...calendars.map(c=>c.id)])].filter(Boolean)}
function scheduleConflictMatches(events,segments,existing,destination){
 return events.filter(e=>{
 if(!e.start||e.status==="cancelled"||e.attendees?.some(a=>a.self&&a.responseStatus==="declined"))return false;
 if(existing&&e._calendarId===destination&&(e.id===existing.id||eventPrivate(e)[BLOCK_PARENT]===existing.id))return false;
 // Linked reminder entries may be available in Google, but still occupy planned travel time.
 return e.transparency!=="transparent"||isTravelBlock(e);
 }).map(event=>{
 const overlaps=segments.filter(s=>eventStart(event)<s.end&&eventEnd(event)>s.start);
 return {event,overlaps};
 }).filter(x=>x.overlaps.length);
}
async function checkSchedule(segments,existing,destination){
 const start=new Date(Math.min(...segments.map(s=>s.start.getTime()))),end=new Date(Math.max(...segments.map(s=>s.end.getTime())));
 const results=await Promise.all(conflictCalendars(destination).map(async calendarId=>{
 try{const events=[];let pageToken;do{
 const response=await calendarClient().events.list({calendarId,timeMin:start.toISOString(),timeMax:end.toISOString(),singleEvents:true,showDeleted:false,maxResults:250,...(pageToken?{pageToken}:{})});
 events.push(...(response.result.items||[]).map(e=>({...e,_calendarId:calendarId})));pageToken=response.result.nextPageToken;
 }while(pageToken);return {events}}
 catch(err){return {events:[],error:calendarId}}
 }));
 const failures=results.filter(r=>r.error).length;
 return {conflicts:scheduleConflictMatches(results.flatMap(r=>r.events),segments,existing,destination),failures,checked:results.length-failures};
}
function scheduleCheckText(result,recurring=false){
 const count=result.conflicts.length;
 return (count?count+" scheduling conflict"+(count===1?"":"s")+" found.":!result.checked?"Availability could not be verified.":result.failures?"No conflicts found in the calendars that responded.":"No scheduling conflicts found.")+" "+(result.failures?result.failures+" calendar(s) could not be checked. ":"")+(recurring?"Only the first occurrence was checked. ":"")+(result.checked?result.checked+" owned calendar(s) checked.":"");
}
function displayScheduleCheck(result,recurring=false){
 $("#scheduleCheckStatus").textContent=scheduleCheckText(result,recurring);
 $("#scheduleConflictList").innerHTML=result.conflicts.map(({event,overlaps})=>`<li><strong>${safe(event.summary||"(No title)")}</strong><small>${safe(calendarName(event))} · ${safe(detailsTime(event))}</small><small>Overlaps: ${safe(overlaps.map(s=>s.title).join(", "))}</small></li>`).join("");
}
async function checkScheduleButton(){
 if(!accessToken||$("#saveEventBtn").disabled)return;
 const existing=editEvent,destination=existing?eventCalendarId(existing):$("#eventCalendar").value||defaultEventCalendar();
 let segments;try{segments=formSchedule()}catch(err){$("#scheduleCheckStatus").textContent=err.message;return}
 const version=++scheduleCheckVersion;setEventBusy(true);$("#scheduleConflictList").innerHTML="";$("#scheduleCheckStatus").textContent="Checking your calendars…";
 try{const result=await checkSchedule(segments,existing,destination);
 if(version===scheduleCheckVersion)displayScheduleCheck(result,!existing&&$("#eventRepeat").value!=="none")}
 catch(err){if(version===scheduleCheckVersion)$("#scheduleCheckStatus").textContent="Could not check availability. "+googleErrorText(err)}
 finally{setEventBusy(false)}
}
function setEventBusy(busy){$("#checkScheduleBtn").disabled=busy;$("#saveEventBtn").disabled=busy;$("#closeEventDialog").disabled=busy;$("#deleteEventBtn").disabled=busy;$("#deleteSeriesBtn").disabled=busy}
async function deleteEvent(series=false){
 const event=editEvent;if(!accessToken||!event||!canDelete(event)||$("#saveEventBtn").disabled)return;
 const target=series?event.recurringEventId:event.id;if(!target)return;
 const detail=series?"Delete the entire repeating series (all past and future occurrences)":event.recurringEventId?"Delete only this occurrence":"Delete this event";
 if(!confirm(detail+' of "'+(event.summary||"Untitled event")+'"? This removes it from Google Calendar.'+(event.attendees?.length?" Guests will be notified.":"")))return;
 setEventBusy(true);const button=$(series?"#deleteSeriesBtn":"#deleteEventBtn");const old=button.textContent;button.textContent="Deleting…";
 try{await calendarClient().events.delete({calendarId:eventCalendarId(event),eventId:target,sendUpdates:"all"});removeTaskCalendarBlock(event);try{await removeRelatedTravelBlocks(eventCalendarId(event),event,series)}catch(err){alert("The event was deleted, but some linked travel blocks may remain in Google Calendar. Remove those blocks manually: "+googleErrorText(err))}await syncAfterCalendarWrite(button);$("#eventDialog").close();editEvent=null;await fetchCalendarEvents();if(calendarTaskLoaded)loadCalendarTasks()}
 catch(err){alert("Could not delete the event: "+googleErrorText(err))}
 finally{button.textContent=old;setEventBusy(false)}
}
function openEventDialog(date=selectedDate,event=null){
 if(!accessToken||event&&!canEdit(event))return;
 taskSchedulePendingId=null;editEvent=event;$("#eventForm").reset();clearScheduleCheck();$("#eventCalendar").value=event?eventCalendarId(event):defaultEventCalendar();$("#eventCalendar").disabled=!!event;$("#eventDialogTitle").textContent=event?"Edit event":"New event";$("#saveEventBtn").textContent=event?"Save changes":"Save to Google Calendar";
 $("#eventEditNote").textContent=event?.recurringEventId?"Changes apply to this occurrence only.":event?.attendees?.length?"This event has guests. Changes may affect their calendars.":"";
 $("#eventTitle").value=event?.summary||"";$("#eventLocation").value=event?.location||"";$("#eventDescription").value=event?.description||"";
 $("#eventDate").value=event?eventDate(event):dateKey(date);
 $("#eventEndDate").value=event?(event.end.date?dateKey(shiftDate(new Date(event.end.date+"T12:00:00"),-1)):dateKey(new Date(event.end.dateTime))):dateKey(date);
 $("#eventAllDay").checked=!!event?.start.date;
 if(event?.start.dateTime){$("#eventStart").value=localTime(event.start.dateTime);$("#eventEnd").value=localTime(event.end.dateTime)}
 $("#eventRepeat").value="none";$("#repeatEnd").value="never";$("#eventRepeatCount").value="10";$("#repeatFieldset").hidden=!!event;syncRepeatFields();
 $("#deleteEventBtn").hidden=!event||!canDelete(event);$("#deleteEventBtn").textContent=event?.recurringEventId?"Delete this occurrence":"Delete event";
 $("#deleteSeriesBtn").hidden=!event?.recurringEventId||!canDelete(event);
 $("#eventEditNote").textContent=event?.recurringEventId?"Edits apply to this occurrence only. To remove the entire series, use Delete entire series.":event?.attendees?.length?"This event has guests. Changes may affect their calendars.":"";
 initEventDetails(event);syncTimeFields();editSnapshot=formTimes();lastFormStart=editSnapshot.date;$("#eventDialog").showModal();
}
function duplicateEvent(source){
 if(!source?.start||!accessToken)return;
 openEventDialog(new Date(eventDate(source)+"T12:00:00"));$("#eventDialogTitle").textContent="Duplicate event";
 $("#eventCalendar").value=eventCalendarId(source);$("#eventTitle").value=source.summary||"";$("#eventLocation").value=source.location||"";$("#eventDescription").value=source.description||"";
 $("#eventDate").value=eventDate(source);$("#eventEndDate").value=source.end?.date?dateKey(shiftDate(new Date(source.end.date+"T12:00:00"),-1)):dateKey(eventEnd(source));$("#eventAllDay").checked=!!source.start.date;
 if(source.start.dateTime){$("#eventStart").value=localTime(source.start.dateTime);$("#eventEnd").value=localTime(source.end.dateTime)}
 initEventDetails(source);eventTasks=eventTasks.map(t=>({...t,done:false}));renderEventTasks();originalAttachments=[];attachmentsDirty=eventAttachments.length>0;
 syncTimeFields();updateTravelPreview();lastFormStart=$("#eventDate").value;
 $("#eventEditNote").textContent="Choose the new date. This copies event details, checklist (unchecked), reminders and attachment links, but not guests or the repeat schedule.";
}
$("#enableMultiCalendarBtn").addEventListener("click",enableMultipleCalendars);
$("#calendarSelector").addEventListener("change",()=>{activeCalendar=$("#calendarSelector").value;localStorage.setItem(ACTIVE_CAL_KEY,activeCalendar);updateOptionsSummary();$("#calendarOptions").open=false;fetchCalendarEvents()});
$("#eventCategoryFilter").addEventListener("change",()=>{categoryFilter=$("#eventCategoryFilter").value;updateOptionsSummary();$("#calendarOptions").open=false;if(eventsLoaded)renderCalendar()});
$("#calendarSearchForm").addEventListener("submit",e=>{e.preventDefault();if(!accessToken){alert("Connect Google Calendar first.");return}const from=$("#searchFrom").value,to=$("#searchTo").value,query=$("#calendarSearchInput").value.trim();if(!from||!to||to<from||Date.parse(to)-Date.parse(from)>730*86400000){alert("Choose a valid search range of at most two years.");return}searchRange={from,to,query};setSearchMode(true);$("#calendarOptions").open=false;fetchCalendarEvents()});
$("#exitSearchBtn").addEventListener("click",()=>{searchRange=null;setSearchMode(false);fetchCalendarEvents()});
$("#calendarExportBtn").addEventListener("click",exportCSV);
$("#calendarPrintBtn").addEventListener("click",printSchedule);
$("#searchFrom").value=dateKey(shiftDate(new Date(),-180));$("#searchTo").value=dateKey(shiftDate(new Date(),185));updateCalendarSelectors();
$("#connectCalendarBtn").addEventListener("click",connectCalendar);$("#refreshCalendarBtn").addEventListener("click",()=>accessToken?fetchCalendarEvents():connectCalendar());$("#disconnectCalendarBtn").addEventListener("click",()=>{if(accessToken&&window.google?.accounts?.oauth2)window.google.accounts.oauth2.revoke(accessToken,()=>{});accessToken=null;driveToken=null;driveExpires=0;calendarRequest++;calendarListAllowed=false;calendarListReady=false;calendars=[{id:"primary",name:"Primary calendar"}];activeCalendar="primary";eventsLoaded=false;searchRange=null;setSearchMode(false);updateCalendarSelectors();localStorage.removeItem(GOOGLE_SESSION_KEY);if(window.gapi?.client)window.gapi.client.setToken(null);calendarEvents=[];calendarTaskRequest++;calendarTaskEvents=[];calendarTaskLoaded=false;calendarTaskStatus="Connect Google Calendar to load event checklists.";renderCalendarTaskList();visibleConflictIndex.clear();$("#visibleConflictSummary").hidden=true;$("#calendarGrid").innerHTML='<p class="calendar-loading">Connect Google Calendar to load your schedule.</p>';setCalendarStatus("Not connected. Sign in to display your calendar.")});
$$("[data-calendar-mode]").forEach(b=>b.addEventListener("click",()=>{calendarMode=b.dataset.calendarMode;calendarCursor=new Date(selectedDate);monthShowAll=false;$$("[data-calendar-mode]").forEach(x=>x.classList.toggle("active",x===b));fetchCalendarEvents()}));
$("#calendarPrev").addEventListener("click",()=>{calendarCursor=calendarMode==="month"?new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()-1,1):shiftDate(calendarCursor,calendarMode==="week"?-7:-1);selectedDate=new Date(calendarCursor);monthShowAll=false;fetchCalendarEvents()});
$("#calendarNext").addEventListener("click",()=>{calendarCursor=calendarMode==="month"?new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+1,1):shiftDate(calendarCursor,calendarMode==="week"?7:1);selectedDate=new Date(calendarCursor);monthShowAll=false;fetchCalendarEvents()});
$("#calendarToday").addEventListener("click",()=>{calendarCursor=new Date();selectedDate=new Date();monthShowAll=false;fetchCalendarEvents()});
$("#calendarGrid").addEventListener("click",e=>{
 if(e.target.closest("[data-linked-personal-task],.linked-task-control"))return;
 if(e.target.closest("#scheduleLayoutToggle")){scheduleLayout=scheduleLayout==="grid"?"list":"grid";renderCalendar();return}
 if(e.target.closest("#timelineNow")){updateNowLine();positionTimeline(true);return}
 const add=e.target.closest("[data-timeline-add]");if(add){openEventDialog(new Date(add.dataset.timelineAdd+"T12:00:00"));return}
 const day=e.target.closest("[data-timeline-day]");if(day&&calendarMode==="week"){selectedDate=new Date(day.dataset.timelineDay+"T12:00:00");calendarCursor=new Date(selectedDate);calendarMode="day";$$("[data-calendar-mode]").forEach(x=>x.classList.toggle("active",x.dataset.calendarMode==="day"));fetchCalendarEvents();return}


 const dupe=e.target.closest("[data-duplicate-event]");if(dupe){const event=calendarEvents.find(x=>eventKey(x)===dupe.dataset.duplicateEvent);if(event)duplicateEvent(event);return}
 const edit=e.target.closest("[data-edit-event]");if(edit){const event=calendarEvents.find(x=>eventKey(x)===edit.dataset.editEvent);if(event)openEventDialog(selectedDate,event);return}
 if(e.target.closest("a"))return;
 const detail=e.target.closest("[data-details-event]");if(detail){const event=calendarEvents.find(x=>eventKey(x)===detail.dataset.detailsEvent);if(event)openEventDetails(event);return}
 if(e.target.closest("#monthAgendaToggle")){monthShowAll=!monthShowAll;renderMonth();return}
 const cell=e.target.closest("[data-select-date]");if(cell){selectedDate=new Date(cell.dataset.selectDate+"T12:00:00");if(calendarMode==="month")renderCalendar();else{calendarCursor=new Date(selectedDate);fetchCalendarEvents()}}
});
$("#addCalendarEventBtn").addEventListener("click",()=>openEventDialog(selectedDate));
$("#eventAllDay").addEventListener("change",()=>{syncTimeFields();updateTravelPreview()});
$("#eventForm").addEventListener("input",()=>{updateTravelPreview();clearScheduleCheck()});$("#eventForm").addEventListener("change",()=>{updateTravelPreview();clearScheduleCheck()});$("#checkScheduleBtn").addEventListener("click",checkScheduleButton);
$("#addEventTask").addEventListener("click",addEventTask);
$("#eventTaskInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addEventTask()}});
$("#eventTaskList").addEventListener("change",e=>{if(e.target.matches("[data-task-check]")){const i=Number(e.target.dataset.taskCheck);eventTasks[i].done=e.target.checked;renderEventTasks()}});
$("#eventTaskList").addEventListener("click",e=>{const b=e.target.closest("[data-task-remove]");if(b){eventTasks.splice(Number(b.dataset.taskRemove),1);renderEventTasks()}});
$("#eventReminderMode").addEventListener("change",()=>{if(reminderMode()==="custom"&&!eventReminders.length)eventReminders.push({method:"popup",minutes:15});renderEventReminders()});
$("#addReminderBtn").addEventListener("click",()=>{if(eventReminders.length<5){eventReminders.push({method:"popup",minutes:30});renderEventReminders()}});
$("#eventReminderRows").addEventListener("input",e=>{const i=e.target.dataset.reminderMinutes;if(i!==undefined)eventReminders[Number(i)].minutes=e.target.value===""?NaN:Number(e.target.value)});
$("#eventReminderRows").addEventListener("change",e=>{const i=e.target.dataset.reminderMethod;if(i!==undefined)eventReminders[Number(i)].method=e.target.value});
$("#eventReminderRows").addEventListener("click",e=>{const b=e.target.closest("[data-reminder-remove]");if(b){eventReminders.splice(Number(b.dataset.reminderRemove),1);renderEventReminders()}});
$("#uploadAttachmentBtn").addEventListener("click",uploadSelectedFiles);
$("#eventAttachmentList").addEventListener("click",e=>{const b=e.target.closest("[data-attachment-remove]");if(b&&!uploading){eventAttachments.splice(Number(b.dataset.attachmentRemove),1);attachmentsDirty=true;renderEventAttachments()}});

 $("#eventRepeat").addEventListener("change",()=>{syncRepeatFields();updateTravelPreview()});
 $("#repeatEnd").addEventListener("change",syncRepeatFields);
 $("#deleteEventBtn").addEventListener("click",()=>deleteEvent(false));
 $("#deleteSeriesBtn").addEventListener("click",()=>deleteEvent(true));
 $("#eventDialog").addEventListener("cancel",e=>{if($("#saveEventBtn").disabled)e.preventDefault()});
$("#eventDate").addEventListener("change",()=>{const start=$("#eventDate").value,end=$("#eventEndDate");if(!start)return;if(lastFormStart&&end.value){const delta=Math.round((Date.parse(start)-Date.parse(lastFormStart))/86400000);end.value=dateKey(shiftDate(new Date(end.value+"T12:00:00"),delta))}else end.value=start;lastFormStart=start;updateTravelPreview()});
$("#eventForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!accessToken)return;
 const linkedTaskId=taskSchedulePendingId||linkedPersonalTaskId(editEvent);
 const existing=editEvent, destination=existing?eventCalendarId(existing):($("#eventCalendar").value||defaultEventCalendar());if(!calendars.some(c=>c.id===destination)){alert("Choose an owned calendar.");return}const t=formTimes(), title=$("#eventTitle").value.trim();if(!title){alert("Enter an event title.");return}
 const resource={summary:title,location:$("#eventLocation").value.trim(),description:$("#eventDescription").value};
 let recurrence=null;
 if(!existing){try{recurrence=recurrenceRule()}catch(err){alert(err.message);return}
 if(recurrence&&$("#eventRepeat").value==="weekdays"&&[0,6].includes(new Date(t.date+"T12:00:00").getDay())){alert("Choose a weekday for the first occurrence.");return}}
 if($("#eventTaskInput").value.trim()){if(eventTasks.length>=MAX_TASKS){alert("Maximum 20 subtasks per event.");return}addEventTask()}
 try{appendEventMetadata(resource,existing)}catch(err){alert(err.message);return}
 const timingChanged=!existing||JSON.stringify(t)!==JSON.stringify(editSnapshot);
 if(timingChanged){
 if(t.allDay){if(t.endDate<t.date){alert("The end date must be on or after the start date.");return}resource.start={date:t.date};resource.end={date:dateKey(shiftDate(new Date(t.endDate+"T12:00:00"),1))}}
 else{const start=new Date(t.date+"T"+t.start+":00"),end=new Date(t.endDate+"T"+t.end+":00");if(!(end>start)){alert("The end must be after the start.");return}resource.start={dateTime:start.toISOString()};resource.end={dateTime:end.toISOString()}}
 }
 if(recurrence){resource.recurrence=[recurrence];if(!t.allDay){const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";resource.start.timeZone=zone;resource.end.timeZone=zone}}
 const btn=$("#saveEventBtn");if(btn.disabled)return;
 let plan,segments;try{plan=t.allDay?emptyTravel():readTravelForm();segments=formSchedule(t,plan)}catch(err){alert(err.message);return}
 const checkVersion=++scheduleCheckVersion;
 setEventBusy(true);btn.textContent="Checking schedule…";$("#scheduleCheckStatus").textContent="Checking your calendars…";$("#scheduleConflictList").innerHTML="";
 try{
 const availability=await checkSchedule(segments,existing,destination);
 if(checkVersion!==scheduleCheckVersion){$("#scheduleCheckStatus").textContent="Details changed. Check again or save to recheck.";return}
 displayScheduleCheck(availability,!!recurrence);
 if(availability.conflicts.length||availability.failures){
 const names=availability.conflicts.slice(0,5).map(x=>x.event.summary||"(No title)").join(", ");
 if(!confirm(scheduleCheckText(availability,!!recurrence)+(names?"\n\nConflicts: "+names:"")+"\n\nSave anyway?"))return;
 }
 btn.textContent="Saving…";
 if(attachmentsDirty){resource.attachments=await mergeAttachments(existing);if(resource.attachments.length>MAX_ATTACHMENTS)throw new Error("Maximum 25 attachments per event.")}
 const attachmentFlag=attachmentsDirty?{supportsAttachments:true}:{};
 let saved;
 if(existing){saved=await calendarClient().events.patch({calendarId:eventCalendarId(existing),eventId:existing.id,resource,...attachmentFlag,...(existing.attendees?.length?{sendUpdates:"all"}:{})})}
 else{saved=await calendarClient().events.insert({calendarId:destination,resource,...attachmentFlag})}
 if(linkedTaskId){const booked=saved?.result?.id?saved.result:existing?{...existing,...resource}:null;if(booked?.id)recordTaskCalendarBlock(linkedTaskId,destination,booked,resource)}
 if(plan.reserve||Object.keys(plan.alerts||{}).length||existing){
 try{const parent=saved?.result?.id?saved.result:existing?(await calendarClient().events.get({calendarId:destination,eventId:existing.id})).result:null;if(!parent?.id){if(plan.reserve||Object.keys(plan.alerts||{}).length||readTravel(existing).reserve||Object.keys(readTravel(existing).alerts||{}).length)throw new Error("No event ID returned")}else await syncTravelBlocks(destination,parent,plan)}
 catch(err){alert("Your event was saved, but linked blocks or buffer alerts may be incomplete. Edit and save the original event again to retry. "+googleErrorText(err))}
 }
 await syncAfterCalendarWrite(btn);
 rememberCategory($("#eventCategory").value.trim().slice(0,80));if(!existing&&activeCalendar!=="__all__"&&$("#eventCalendar").value&&$("#eventCalendar").value!==activeCalendar){activeCalendar=$("#eventCalendar").value;localStorage.setItem(ACTIVE_CAL_KEY,activeCalendar);updateCalendarSelectors()}
 $("#eventDialog").close();e.target.reset();editEvent=null;taskSchedulePendingId=null;syncTimeFields();if(!existing&&searchRange){searchRange=null;setSearchMode(false)}calendarCursor=new Date(t.date+"T12:00:00");selectedDate=new Date(calendarCursor);await fetchCalendarEvents();if(calendarTaskLoaded)loadCalendarTasks()
 }catch(err){alert("Could not save the event: "+googleErrorText(err))}
 finally{setEventBusy(false);btn.textContent=existing?"Save changes":"Save to Google Calendar"}
});
$("#closeEventDialog").addEventListener("click",()=>$("#eventDialog").close());
// Private Web Push settings. Credentials are entered on-device, never in GitHub.
const PUSH_PREF_KEY="myLifeHQ.push.v1";
const pushDefaults=()=>({url:"",secret:"",publicKey:"",enabled:false,events:true,buffers:true,autoBuffers:false,tasks:true,daily:true,taskSummary:true,taskTime:"09:00",dailyTime:"07:00",taskSummaryTime:"07:15",lastSync:0,lastCount:0});
let pushPrefs=pushDefaults(),pushRegistration=null,pushSyncTimer=null,pushSyncRunning=false,pushSyncAgain=false,pushSyncPromise=null,pushBusy=false,pushTaskFingerprint=JSON.stringify(data.tasks);
try{pushPrefs={...pushDefaults(),...JSON.parse(localStorage.getItem(PUSH_PREF_KEY)||"{}")}}catch{}
const pushPersist=()=>localStorage.setItem(PUSH_PREF_KEY,JSON.stringify(pushPrefs));
function validPushUrl(value){try{const u=new URL(value.trim());return u.protocol==="https:"&&u.hostname.endsWith(".workers.dev")&&!u.username&&!u.password&&!u.port&&u.pathname==="/"&&!u.search&&!u.hash?u.origin:""}catch{return ""}}
function pushStatus(message){$("#pushStatus").textContent=message}
function renderPushSettings(){
 $("#pushWorkerUrl").value=pushPrefs.url;$("#pushSecret").value=pushPrefs.secret;
 for(const [key,id] of Object.entries({events:"pushEvents",buffers:"pushBuffers",autoBuffers:"pushAutoBuffers",tasks:"pushTasks",daily:"pushDaily",taskSummary:"pushTaskSummary"}))$("#"+id).checked=!!pushPrefs[key];
 for(const [key,id] of Object.entries({taskTime:"pushTaskTime",dailyTime:"pushDailyTime",taskSummaryTime:"pushTaskSummaryTime"}))$("#"+id).value=pushPrefs[key];
 updatePushButtons();
}
function updatePushButtons(){
 $("#pushConnectBtn").disabled=pushBusy||pushPrefs.enabled;
 $("#pushWorkerUrl").disabled=pushBusy||pushPrefs.enabled;$("#pushSecret").disabled=pushBusy||pushPrefs.enabled;
 $("#pushEnableBtn").disabled=pushBusy||!pushPrefs.publicKey||pushPrefs.enabled||!pushRegistration;
 $("#pushTestBtn").disabled=pushBusy||!pushPrefs.enabled;$("#pushSyncBtn").disabled=pushBusy||pushSyncRunning||!pushPrefs.enabled;$("#pushDisableBtn").disabled=pushBusy||pushSyncRunning||!pushPrefs.enabled;$("#pushScheduledTestBtn").disabled=pushBusy||!pushPrefs.enabled;$("#pushCheckServiceBtn").disabled=pushBusy||!(pushPrefs.publicKey||taskCloud.enabled);$("#pushRunDueBtn").disabled=pushBusy||!pushPrefs.enabled;$("#pushRepairBtn").disabled=pushBusy||!pushPrefs.publicKey||!pushRegistration;
 $("#pushConnectionState").textContent=pushPrefs.enabled?"Notifications enabled on this device":pushPrefs.publicKey?"Service connected. Enable notifications on your iPhone.":"Not connected";
 $("#pushLastSync").textContent=pushPrefs.lastSync?"Last synced "+new Date(pushPrefs.lastSync).toLocaleString()+" · "+pushPrefs.lastCount+" reminder(s) scheduled.":"No notification schedule synced yet.";
}
async function pushApi(path,body={},config=pushPrefs){
 const url=validPushUrl(config.url);if(!url||typeof config.secret!=="string"||config.secret.length<32)throw Error("Enter your Worker URL and private pairing key.");
 const response=await fetch(url+path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.secret},body:JSON.stringify(body),cache:"no-store"});
 let result;try{result=await response.json()}catch{throw Error("Worker did not return a valid response. Check that you deployed the notification code.")}
 if(!response.ok)throw Error(result.error||"Notification service returned "+response.status);
 return result;
}
function pushSupported(){return !!(navigator.serviceWorker&&typeof PushManager!=="undefined"&&typeof Notification!=="undefined")}
function pushPublicKey(value){return Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))}
async function connectPushService(){
 if(pushBusy||pushPrefs.enabled)return;
 const config={url:validPushUrl($("#pushWorkerUrl").value),secret:$("#pushSecret").value.trim()};
 if(!config.url||config.secret.length<32){pushStatus("Enter the full HTTPS workers.dev URL and the private pairing key (at least 32 characters).");return}
 pushBusy=true;updatePushButtons();pushStatus("Connecting to your private Worker…");
 try{const result=await pushApi("/setup",{},config);if(pushPublicKey(result.publicKey).length!==65)throw Error("Invalid public key from Worker.");
 pushPrefs={...pushPrefs,...config,publicKey:result.publicKey,enabled:false};pushPersist();
 pushStatus(pushSupported()?"Service connected. Tap Enable on this device next.":"Service connected. Open My Life HQ from your iPhone Home Screen to enable notifications.");
 }catch(err){pushStatus(err.message)}
 finally{pushBusy=false;updatePushButtons()}
}
async function enablePushDevice(){
 if(pushBusy||pushPrefs.enabled||!pushPrefs.publicKey)return;
 if(!pushSupported()||!pushRegistration){pushStatus("Open My Life HQ from your iPhone Home Screen (iOS 16.4 or later), then try again.");return}
 pushBusy=true;updatePushButtons();pushStatus("Waiting for notification permission…");
 try{
 // Call subscribe directly from the button gesture so iOS can display its permission prompt.
 const subscription=await pushRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushPublicKey(pushPrefs.publicKey)});
 await pushApi("/subscribe",{subscription:subscription.toJSON()});pushPrefs.enabled=true;pushPersist();
 pushStatus("Notifications enabled. Syncing your reminders…");queueNotificationSync(true);
 }catch(err){pushStatus("Could not enable notifications: "+err.message+". Check iPhone notification permission and Home Screen installation.")}
 finally{pushBusy=false;updatePushButtons()}
}
async function testPushDevice(){
 if(pushBusy||!pushPrefs.enabled)return;pushBusy=true;updatePushButtons();pushStatus("Sending a test notification…");
 try{await pushApi("/test");pushStatus("Test accepted by the push service. Look for a My Life HQ notification on your iPhone.")}
 catch(err){pushStatus(err.message)}finally{pushBusy=false;updatePushButtons()}
}
async function disablePushDevice(){
 if(pushBusy||pushSyncRunning||!pushPrefs.enabled)return;
 if(!confirm("Turn off My Life HQ notifications and clear scheduled reminders on the server? Google Calendar reminders are unchanged."))return;
 pushBusy=true;updatePushButtons();try{await pushApi("/disable");pushPrefs.enabled=false;pushPrefs.lastSync=0;pushPrefs.lastCount=0;pushPersist();
 try{const sub=await pushRegistration?.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch{}
 pushStatus("Notifications disabled and scheduled reminders cleared.");
 }catch(err){pushStatus("Could not disable notifications: "+err.message)}finally{pushBusy=false;updatePushButtons()}
}
function savePushOptions(){
 for(const [key,id] of Object.entries({events:"pushEvents",buffers:"pushBuffers",autoBuffers:"pushAutoBuffers",tasks:"pushTasks",daily:"pushDaily",taskSummary:"pushTaskSummary"}))pushPrefs[key]=$("#"+id).checked;
 for(const [key,id] of Object.entries({taskTime:"pushTaskTime",dailyTime:"pushDailyTime",taskSummaryTime:"pushTaskSummaryTime"})){const value=$("#"+id).value;if(/^\d\d:\d\d$/.test(value))pushPrefs[key]=value;}
 pushPersist();queueNotificationSync(true);
}
function notificationTaskChange(){
 const fingerprint=JSON.stringify(data.tasks);if(fingerprint===pushTaskFingerprint)return;pushTaskFingerprint=fingerprint;queueNotificationSync(true);
}
function pushDayTime(day,time){const [h,m]=time.split(":").map(Number),d=new Date(day);d.setHours(h,m,0,0);return d}
function popupMinutes(event,defaults=[]){
 const reminders=event.reminders?.useDefault===false?(event.reminders.overrides||[]):defaults;
 return [...new Set(reminders.filter(r=>r.method==="popup"&&Number.isInteger(Number(r.minutes))&&r.minutes>=0&&r.minutes<=40320).map(r=>Number(r.minutes)))];
}
function pushEventUsable(e){return e?.start&&e.status!=="cancelled"&&!e.attendees?.some(a=>a.self&&a.responseStatus==="declined")}
function schedulePushJobs(events,tasks,prefs,now=new Date()){
 const limit=shiftDate(now,14),jobs=new Map(),linked=new Set(events.filter(isTravelBlock).map(e=>JSON.stringify([eventCalendarId(e),eventPrivate(e)[BLOCK_PARENT],eventPrivate(e)[BLOCK_KIND]])));
 const add=(id,due,title,body)=>{const stamp=due instanceof Date?due.getTime():due;if(Number.isFinite(stamp)&&stamp>=now.getTime()-10000&&stamp<=limit.getTime()){
 const key=id+"|"+stamp;if(!jobs.has(key))jobs.set(key,{id:key,due:stamp,title:String(title).slice(0,160),body:String(body).slice(0,300)})}};
 const timedBody=(name,start)=>name+" · "+start.toLocaleString(undefined,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
 for(const e of events.filter(pushEventUsable)){
 const start=eventStart(e),name=e.summary||"Calendar event",id=eventKey(e),isBlock=isTravelBlock(e);
 if(isBlock){
 if(prefs.buffers){const minutes=popupMinutes(e,e._defaultReminders);if(!minutes.length&&prefs.autoBuffers)minutes.push(0);
 for(const m of minutes)add("buffer:"+id,start.getTime()-m*60000,eventPrivate(e)[BLOCK_KIND]==="drive"?"Time to leave":"Buffer reminder",timedBody(name,start));}
 continue;
 }
 if(prefs.events)for(const m of popupMinutes(e,e._defaultReminders))add("event:"+id,start.getTime()-m*60000,"Event reminder",e.start.date?name+" · "+e.start.date:timedBody(name,start));
 if(prefs.buffers&&e.start.dateTime){
 const plan=readTravel(e);for(const block of travelBlocks(start,eventEnd(e),plan)){
 if(linked.has(JSON.stringify([eventCalendarId(e),e.id,block.kind])))continue;
 const reminder=plan.alerts?.[block.kind],minutes=reminder?.method==="popup"?[Number(reminder.minutes)]:prefs.autoBuffers?[0]:[];
 for(const m of minutes)add("plan:"+id+":"+block.kind,block.start.getTime()-m*60000,block.kind==="drive"?"Time to leave":"Buffer reminder",timedBody(block.title+" · "+name,block.start));
 }}
 }
 const dayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate()),open=tasks.filter(t=>!t.done);
 for(const t of open.filter(t=>t.date)){
 if(t.reminderMode==="none")continue;
 if(t.reminderMode==="custom"){if(!taskCloud.url&&t.reminderAt)add("task-custom:"+t.id,t.reminderAt,"Task reminder",t.title);continue}
 if(prefs.tasks){const day=new Date(t.date+"T00:00:00");add("task:"+t.id,pushDayTime(day,t.time||prefs.taskTime),"Task due today",t.title||"Untitled task")}
 }
 for(let i=0;i<=14;i++){
 const day=shiftDate(dayStart,i),key=dateKey(day),next=shiftDate(day,1),dueTasks=open.filter(t=>t.date&&t.date<=key),upcoming=open.filter(t=>t.date&&t.date>=key&&t.date<=dateKey(shiftDate(day,7)));
 if(prefs.daily){
 const dayEvents=events.filter(e=>pushEventUsable(e)&&!isTravelBlock(e)&&eventStart(e)<next&&eventEnd(e)>day).sort((a,b)=>eventStart(a)-eventStart(b));
 const description=dayEvents.slice(0,3).map(e=>(e.start.date?"All day":timelineClock(eventStart(e)))+" "+(e.summary||"Event")).join(" · ");
 add("daily:"+key,pushDayTime(day,prefs.dailyTime),"Today's schedule",dayEvents.length?(dayEvents.length+" event(s): "+description+(dueTasks.length?" · "+dueTasks.length+" due/overdue task(s)":"")):("No calendar events scheduled."+ (dueTasks.length?" "+dueTasks.length+" due/overdue task(s).":"")));
 }
 if(prefs.taskSummary)add("task-summary:"+key,pushDayTime(day,prefs.taskSummaryTime),"Upcoming tasks",upcoming.length?upcoming.length+" task(s) due in the next 7 days: "+upcoming.slice(0,4).map(t=>t.title).join(" · ")+(dueTasks.filter(t=>t.date<key).length?" · Overdue tasks: "+dueTasks.filter(t=>t.date<key).length:""):(dueTasks.length?dueTasks.length+" overdue task(s).":"No upcoming dated tasks."));
 }
 return [...jobs.values()].sort((a,b)=>a.due-b.due);
}
async function loadPushCalendarEvents(){
 if(!accessToken||!gapiReady)throw Error("Connect Google Calendar to sync event and schedule notifications. Previously synced reminders are kept.");
 if(calendarListAllowed&&!calendarListReady)throw Error("Could not load your owned calendars. Previously synced reminders are kept.");
 const now=new Date(),start=shiftDate(now,-1),end=shiftDate(now,43);const events=[];
 for(const calendar of calendars){let pageToken,defaults=[];do{
 const response=await calendarClient().events.list({calendarId:calendar.id,timeMin:start.toISOString(),timeMax:end.toISOString(),singleEvents:true,showDeleted:false,maxResults:250,...(pageToken?{pageToken}:{})});
 defaults=response.result.defaultReminders||defaults;
 events.push(...(response.result.items||[]).map(e=>({...e,_calendarId:calendar.id,_defaultReminders:defaults})));pageToken=response.result.nextPageToken;
 }while(pageToken)}
 return events;
}
async function hashPushJob(job){const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(job.id));return {...job,id:[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,"0")).join("")}}
async function syncPushSchedule(allowRemote=false){
 if(!pushPrefs.enabled&&!(allowRemote&&taskCloud.enabled))return {ok:false,skipped:true};
 if(pushSyncPromise){await pushSyncPromise;return syncPushSchedule(allowRemote)}
 const work=async()=>{
 pushSyncRunning=true;updatePushButtons();pushStatus("Syncing notification schedule…");
 try{
 let snapshot={...pushPrefs},local=pushPrefs.enabled;
 if(!local){
 const status=await pushApi("/status",{},taskCloud);
 if(!status.paired)return {ok:false,skipped:true};
 if(!status.scheduleSettings?.prefs)throw Error("Open My Life HQ on your iPhone and tap Sync reminders now once to share notification preferences.");
 snapshot={...snapshot,...status.scheduleSettings.prefs,url:taskCloud.url,secret:taskCloud.secret};
 const current=calendars.map(c=>c.id).sort().join("|"),expected=(status.scheduleSettings.calendarIds||[]).slice().sort().join("|");
 if(current!==expected)throw Error("Your phone and computer have different connected calendars. Match the calendar permissions, then sync.");
 }
 const needsCalendar=snapshot.events||snapshot.buffers||snapshot.daily;
 const events=needsCalendar?await loadPushCalendarEvents():[];
 const jobs=schedulePushJobs(events,data.tasks,snapshot);
 const selected=await Promise.all(jobs.slice(0,400).map(hashPushJob));
 if(local&&!pushPrefs.enabled)return {ok:false,skipped:true};
 const settings=Object.fromEntries(["events","buffers","autoBuffers","tasks","daily","taskSummary","taskTime","dailyTime","taskSummaryTime"].map(k=>[k,snapshot[k]]));
 const result=await pushApi("/sync",{jobs:selected,...(local?{settings,calendarIds:calendars.map(c=>c.id)}:{})},snapshot);
 if(local){pushPrefs.lastSync=Date.now();pushPrefs.lastCount=result.scheduled;pushPersist()}
 pushStatus("Synced "+result.scheduled+" reminder(s) for up to 14 days. "+(jobs.length>400?"Only the earliest 400 fit. ":"")+"Scheduled notifications are sent to your paired iPhone.");
 return {ok:true,scheduled:result.scheduled};
 }catch(err){pushStatus("Notification schedule not updated: "+err.message);return {ok:false,message:err.message}}
 finally{pushSyncRunning=false;updatePushButtons()}
 };
 pushSyncPromise=work();try{return await pushSyncPromise}finally{pushSyncPromise=null;if(pushSyncAgain){pushSyncAgain=false;queueNotificationSync(true)}}
}
async function syncAfterCalendarWrite(btn){
 if(!pushPrefs.enabled&&!taskCloud.enabled)return;
 if(btn)btn.textContent="Scheduling notifications…";
 const result=await syncPushSchedule(true);
 if(!result.ok&&!result.skipped)alert("Calendar change was saved, but My Life HQ notifications were not updated: "+result.message);
}
async function checkPushService(){
 const config=pushPrefs.url&&pushPrefs.secret?pushPrefs:taskCloud;
 try{const s=await pushApi("/status",{},config),fmt=t=>t?new Date(t).toLocaleString():"Not recorded",stale=!s.lastCron||Date.now()-s.lastCron>180000;
 const permission=typeof Notification!=="undefined"?Notification.permission:"Unavailable";
 let local="Unknown";try{local=await pushRegistration?.pushManager?.getSubscription()?"Present":"Missing"}catch{}
 const d=s.diagnostic;
 $("#pushDiagnostics").textContent=[
  "Server paired: "+(s.paired?"yes":"no")+" · Device permission: "+permission+" · Subscription: "+local,
  "Pending: "+s.pending+" · Next: "+fmt(s.next),
  "Last scheduled run: "+fmt(s.lastCron)+(stale?" (not running recently)":""),
  "Last completed run: "+fmt(s.cronFinished),
  s.lastDelivery?"Last delivery: "+fmt(s.lastDelivery.at)+" · "+(s.lastDelivery.kind||"")+" · HTTP "+s.lastDelivery.status+" · "+(s.lastDelivery.source||""):"",
  d?"Background test: "+fmt(d.due)+" · "+d.state+" · "+d.attempts+" attempt(s)":"No background test recorded.",
  s.lastError&&(!s.lastCron||s.lastError>=s.lastCron)?"The most recent scheduled run recorded an error.":""
 ].filter(Boolean).join("\n");
 if(stale)pushStatus("No recent scheduled run. Check Cloudflare Settings → Triggers → Cron Triggers. It must be * * * * *.");
 else if(!s.paired||permission==="denied"||local==="Missing")pushStatus("Check iPhone notification permissions and reconnect this iPhone.");
 else if(s.cronFinished&&s.lastCron-s.cronFinished>120000)pushStatus("The scheduled run started but did not finish. Check Cloudflare Worker logs.");
 else if(d?.state==="sent")pushStatus("The push service accepted the background test. If it was not displayed, check iPhone notification settings and Focus.");
 else pushStatus("Notification diagnostics refreshed.");
 }catch(err){pushStatus("Could not check notification service: "+err.message)}
}
async function runDueNow(){
 if(pushBusy||!pushPrefs.enabled)return;
 pushBusy=true;updatePushButtons();
 try{const r=await pushApi("/run-due");await checkPushService();pushStatus("Manual run checked "+r.checked+" due reminder(s); push service accepted "+r.accepted+". "+(r.unpaired?"Reconnect your iPhone.":""))}
 catch(e){pushStatus("Manual run failed: "+e.message)}finally{pushBusy=false;updatePushButtons()}
}
async function repairPushDevice(){
 if(pushBusy||!pushPrefs.publicKey||!pushRegistration||!pushSupported())return;
 if(!confirm("Reconnect this iPhone as the notification device? Other paired devices will no longer receive alerts."))return;
 pushBusy=true;updatePushButtons();
 try{
 const sub=await pushRegistration.pushManager.getSubscription();
 const subscription=sub||await pushRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushPublicKey(pushPrefs.publicKey)});
 await pushApi("/subscribe",{subscription:subscription.toJSON()});pushPrefs.enabled=true;pushPrefs.lastSync=0;pushPersist();pushStatus("Reconnected. Sync reminders now, then run the test.");
 }catch(e){pushStatus("Reconnect failed: "+e.message)}finally{pushBusy=false;updatePushButtons();if(pushPrefs.enabled)queueNotificationSync(true)}
}
async function scheduledPushTest(){
 if(!pushPrefs.enabled)return;
 try{const s=await pushApi("/test-scheduled");pushStatus("Test scheduled for "+new Date(s.due).toLocaleTimeString()+". Close the app and lock your phone for two to three minutes.")}
 catch(err){pushStatus("Could not schedule test: "+err.message)}
}
function queueNotificationSync(force=false){
 if(!pushPrefs.enabled)return;if(!force&&Date.now()-pushPrefs.lastSync<300000)return;
 if(pushSyncRunning){pushSyncAgain=true;return}
 if(pushSyncTimer)clearTimeout(pushSyncTimer);
 pushSyncTimer=setTimeout(()=>{pushSyncTimer=null;syncPushSchedule()},1000);
}
function openPushSettings(){
 $("#settingsDialog").close();renderPushSettings();$("#pushDialog").showModal();
}
$("#openPushSettings").addEventListener("click",openPushSettings);
$("#closePushDialog").addEventListener("click",()=>$("#pushDialog").close());
$("#pushConnectBtn").addEventListener("click",connectPushService);
$("#pushEnableBtn").addEventListener("click",enablePushDevice);
$("#pushTestBtn").addEventListener("click",testPushDevice);$("#pushScheduledTestBtn").addEventListener("click",scheduledPushTest);$("#pushCheckServiceBtn").addEventListener("click",checkPushService);$("#pushRunDueBtn").addEventListener("click",runDueNow);$("#pushRepairBtn").addEventListener("click",repairPushDevice);
$("#pushSyncBtn").addEventListener("click",()=>queueNotificationSync(true));
$("#pushDisableBtn").addEventListener("click",disablePushDevice);
$("#pushOptions").addEventListener("change",savePushOptions);
if(navigator.serviceWorker)navigator.serviceWorker.ready.then(reg=>{pushRegistration=reg;updatePushButtons()}).catch(()=>{});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)queueNotificationSync()});
setInterval(()=>queueNotificationSync(),15*60*1000);
if(pushPrefs.enabled&&!pushPrefs.events&&!pushPrefs.buffers&&!pushPrefs.daily)queueNotificationSync();

// Event checklists stay in Google Calendar and are edited in place from the Tasks tab.
let calendarTaskEvents=[],calendarTaskRequest=0,calendarTaskLoaded=false,calendarTaskBusy=false,calendarTaskStatus="";
function eventChecklistEntries(event){
 const props=eventPrivate(event),items=[];
 for(let i=0;i<MAX_TASKS;i++){const key=TASK_PREFIX+i;try{const task=JSON.parse(props[key]||"null");if(task&&typeof task.title==="string")items.push({key,title:task.title,done:!!task.done})}catch{}}
 return items;
}
function renderCalendarTaskList(){
 const el=$("#calendarTasksList");if(!el)return;
 const events=calendarTaskEvents.filter(e=>e.start&&e.status!=="cancelled"&&!isTravelBlock(e)).sort((a,b)=>eventStart(a)-eventStart(b));
 const groups=events.map(event=>({event,tasks:eventChecklistEntries(event).filter(t=>taskMatchesView({done:t.done,date:eventDate(event)}))})).filter(g=>g.tasks.length);
 $("#calendarTasksStatus").textContent=calendarTaskStatus||(!accessToken?"Connect Google Calendar to see your event checklists.":"Open Tasks or tap Refresh to load event checklists.");
 $("#calendarTasksCount").textContent=groups.reduce((n,g)=>n+g.tasks.length,0)+" task(s)";
 el.innerHTML=groups.length?groups.map(({event,tasks})=>`<section class="linked-task-group"><button type="button" class="linked-event-title" data-linked-event="${safe(eventKey(event))}">${safe(event.summary||"(No title)")}</button><small>${safe(detailsTime(event))} · ${safe(calendarName(event))}</small>${tasks.map(t=>`<label class="linked-task-row"><input type="checkbox" data-linked-task="${safe(eventKey(event))}" data-linked-key="${safe(t.key)}" ${t.done?"checked":""} ${calendarTaskBusy||!accessToken||!canEdit(event)?"disabled":""}><span class="${t.done?"checked-task":""}">${safe(t.title)}</span></label>`).join("")}</section>`).join(""):(calendarTaskLoaded?'<p class="fine-print">No matching calendar-event tasks in this date range.</p>':"");
 $("#refreshCalendarTasks").disabled=calendarTaskBusy;
}
function syncCalendarTaskEvent(updated){
 if(!updated?.id||!calendarTaskLoaded)return;
 const key=eventKey(updated),index=calendarTaskEvents.findIndex(e=>eventKey(e)===key);
 if(index>=0){calendarTaskEvents[index]=updated;renderCalendarTaskList()}
}
async function loadCalendarTasks(){
 if(!accessToken||!gapiReady){calendarTaskStatus="Connect Google Calendar to load event checklists.";renderCalendarTaskList();return}
 if(calendarTaskBusy)return;const request=++calendarTaskRequest,token=accessToken;
 const from=$("#calendarTaskFrom").value,to=$("#calendarTaskTo").value;
 if(!from||!to||to<from||Date.parse(to)-Date.parse(from)>730*86400000){calendarTaskStatus="Choose a date range of up to two years.";renderCalendarTaskList();return}
 const start=new Date(from+"T00:00:00"),end=shiftDate(new Date(to+"T00:00:00"),1);
 calendarTaskStatus="Loading event checklists…";renderCalendarTaskList();
 try{
 const items=[];for(const calendar of calendars){let pageToken;do{
 const response=await calendarClient().events.list({calendarId:calendar.id,timeMin:start.toISOString(),timeMax:end.toISOString(),singleEvents:true,showDeleted:false,maxResults:250,...(pageToken?{pageToken}:{})});
 if(request!==calendarTaskRequest||accessToken!==token)return;
 items.push(...(response.result.items||[]).filter(e=>e.start&&e.status!=="cancelled"&&eventChecklistEntries(e).length).map(e=>({...e,_calendarId:calendar.id,_calendarName:calendar.name})));pageToken=response.result.nextPageToken;
 }while(pageToken)}
 calendarTaskEvents=items;calendarTaskLoaded=true;calendarTaskStatus="Synced from Google Calendar. Changes update the original event.";
 }catch(err){if(request!==calendarTaskRequest)return;calendarTaskStatus="Could not refresh event checklists. "+googleErrorText(err)}
 renderCalendarTaskList();
}
async function changeCalendarTask(eventKeyValue,key,done){
 if(calendarTaskBusy||!accessToken||!/^mlhq\.task\.\d+$/.test(key))return;
 const event=calendarTaskEvents.find(e=>eventKey(e)===eventKeyValue),old=event&&eventChecklistEntries(event).find(t=>t.key===key);
 if(!event||!old||!canEdit(event))return;
 calendarTaskBusy=true;calendarTaskStatus="Saving checklist…";renderCalendarTaskList();
 try{
 const fresh=(await calendarClient().events.get({calendarId:eventCalendarId(event),eventId:event.id})).result;
 const current=eventChecklistEntries(fresh).find(t=>t.key===key);
 if(!current||current.title!==old.title)throw Error("This checklist changed on another device. Refresh it before trying again.");
 const raw=JSON.parse(eventPrivate(fresh)[key]),updated=JSON.stringify({...raw,done});
 const response=await calendarClient().events.patch({calendarId:eventCalendarId(event),eventId:event.id,resource:{extendedProperties:{private:{[key]:updated}}}});
 const fallback={...fresh,extendedProperties:{...fresh.extendedProperties,private:{...eventPrivate(fresh),[key]:updated}}};
 const merged=replaceCalendarEvent(response.result?.id?response.result:fallback,event);
 syncCalendarTaskEvent(merged);
 if(detailEvent&&eventKey(detailEvent)===eventKey(event)){detailEvent=merged;renderEventDetails(merged)}
 if(eventsLoaded)renderCalendar();calendarTaskStatus="Checklist saved to Google Calendar.";
 }catch(err){calendarTaskStatus="Could not save checklist. "+googleErrorText(err)}
 finally{calendarTaskBusy=false;renderCalendarTaskList()}
}
$("#calendarTaskFrom").value=dateKey(shiftDate(new Date(),-90));$("#calendarTaskTo").value=dateKey(shiftDate(new Date(),180));
$("#refreshCalendarTasks").addEventListener("click",loadCalendarTasks);
$("#calendarTasksList").addEventListener("change",e=>{if(e.target.matches("[data-linked-task]"))changeCalendarTask(e.target.dataset.linkedTask,e.target.dataset.linkedKey,e.target.checked)});
$("#calendarTasksList").addEventListener("click",e=>{const button=e.target.closest("[data-linked-event]");if(button){const event=calendarTaskEvents.find(e=>eventKey(e)===button.dataset.linkedEvent);if(event)openEventDetails(event)}});

// Rich task editor, with recurring occurrences and private Drive photos.
let taskEditorId=null,taskEditorPhotos=[],taskEditorSubtasks=[],taskEditorUploading=false,taskTagFilter="",taskListFilter="";
const taskUrgency=t=>Number(t.urgency)||0;
function taskDateTime(t){if(!t.date)return "";const d=dateLabel(t.date);return d+(t.time?" · "+new Date(t.date+"T"+t.time+":00").toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"")}
function taskMatchesView(t){const today=dateKey(new Date());if(filter==="done")return !!t.done;if(filter==="all")return true;if(t.done)return false;if(filter==="today")return t.date===today;if(filter==="upcoming")return !!t.date&&t.date>today;if(filter==="overdue")return !!t.date&&t.date<today;if(filter==="inbox")return !t.date;return true}
function taskSort(a,b){return (Number(a.done)-Number(b.done))||((a.date||"9999")+(a.time||"23:59")).localeCompare((b.date||"9999")+(b.time||"23:59"))||(taskUrgency(a)||4)-(taskUrgency(b)||4)}
function renderRichTaskList(target,items){
 const el=$(target);if(!items.length){el.className="task-list empty-state";el.textContent="No matching tasks.";return}
 el.className="task-list";el.innerHTML=items.map(t=>`<div class="task-row rich-task-row"><input type="checkbox" data-check="${safe(t.id)}" aria-label="Complete ${safe(t.title)}" ${t.done?"checked":""}><div class="rich-task-content"><button type="button" class="rich-task-title ${t.done?"done":""}" data-edit-task="${safe(t.id)}">${safe(t.title)}</button><div class="rich-task-meta">${taskDateTime(t)?`<span>${safe(taskDateTime(t))}</span>`:""}${t.list?`<span>${safe(t.list)}</span>`:""}${linkedProject(t)?`<span>${safe(linkedProject(t).title)}</span>`:""}${taskUrgency(t)?`<span class="task-urgency urgency-${taskUrgency(t)}">P${taskUrgency(t)}</span>`:""}${!t.done&&blockedDependencies(t).length?'<span class="dependency-warning">Waiting on dependencies</span>':""}${t.repeat&&t.repeat!=="none"?'<span>↻ Repeats</span>':""}${t.reminderMode==="custom"?'<span>🔔 Alert</span>':""}${t.schedule?.length?`<span>▦ ${t.schedule.length} scheduled</span>`:""}${t.photos?.length?`<span>📎 ${t.photos.length}</span>`:""}${t.subtasks?.length?`<span>${t.subtasks.filter(x=>x.done).length}/${t.subtasks.length} subtasks</span>`:""}</div>${t.tags?.length?`<div class="rich-task-tags">${t.tags.map(tag=>`<span>${safe(tag)}</span>`).join("")}</div>`:""}</div><button type="button" class="delete-task" data-delete="${safe(t.id)}" aria-label="Delete ${safe(t.title)}">×</button></div>`).join("");
}
function renderTagFilter(){
 const tags=[...new Set(data.tasks.flatMap(t=>Array.isArray(t.tags)?t.tags:[]))].sort((a,b)=>a.localeCompare(b));
 if(!tags.includes(taskTagFilter))taskTagFilter="";
 $("#taskTagFilter").innerHTML='<option value="">All tags</option>'+tags.map(t=>`<option value="${safe(t)}">${safe(t)}</option>`).join("");$("#taskTagFilter").value=taskTagFilter;
 const lists=[...new Set(data.tasks.map(t=>t.list).filter(Boolean))].sort((a,b)=>a.localeCompare(b));if(!lists.includes(taskListFilter))taskListFilter="";$("#taskListFilter").innerHTML='<option value="">All lists</option>'+lists.map(t=>`<option value="${safe(t)}">${safe(t)}</option>`).join("");$("#taskListFilter").value=taskListFilter;
}
function nextRecurringDate(t){
 const day=new Date(t.date+"T12:00:00");if(!Number.isFinite(day.getTime()))return "";
 const step=Math.max(1,Math.min(365,Number(t.repeatEvery)||1));
 if(t.repeat==="daily")return dateKey(shiftDate(day,step));
 if(t.repeat==="weekly")return dateKey(shiftDate(day,7*step));
 if(t.repeat==="monthly"){
 const anchor=Number(t.repeatAnchor)||day.getDate(),first=new Date(day.getFullYear(),day.getMonth()+step,1,12);
 const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();first.setDate(Math.min(anchor,last));return dateKey(first)
 }return "";
}
function taskReminderAt(t){if(t.reminderMode!=="custom"||!t.date||!t.time)return 0;const due=new Date(t.date+"T"+t.time+":00").getTime(),minutes=Number(t.reminderMinutes);return Number.isFinite(due)&&Number.isInteger(minutes)&&minutes>=0&&minutes<=40320?due-minutes*60000:0}
function completeRichTask(id,done){
 const task=data.tasks.find(t=>t.id===id);if(!task)return;
 const wasDone=!!task.done;if(done&&!wasDone&&blockedDependencies(task).length&&!confirm("This task is waiting on "+dependencyText(task)+". Complete anyway?")){render();refreshTaskLinkedCalendar();return false}task.projectStatus=done?"done":task.projectStatus==="done"?"todo":task.projectStatus;task.done=done;task.completedAt=done?Date.now():0;
 if(done&&!wasDone&&task.repeat&&task.repeat!=="none"&&task.date){
 const nextDate=nextRecurringDate(task);if(nextDate){const series=task.seriesId||task.id;task.seriesId=series;
 const nextId=series+"@"+nextDate;
 if(!data.tasks.some(t=>t.id===nextId)&&!taskRecords.get(nextId)?.deleted){
 const next={...JSON.parse(JSON.stringify(task)),id:nextId,date:nextDate,done:false,projectStatus:"todo",completedAt:0,createdAt:Date.now(),seriesId:series,schedule:[],subtasks:(task.subtasks||[]).map(x=>({...x,done:false}))};
 next.reminderAt=taskReminderAt(next);data.tasks.unshift(next);
 }}
 }save();render();refreshTaskLinkedCalendar();return true;
}
function updateTaskEditorFields(){
 const custom=$("#taskReminderMode").value==="custom",repeat=$("#taskRepeat").value!=="none";
 $("#taskReminderMinutesWrap").hidden=!custom;$("#taskReminderMinutes").required=custom;
 $("#taskRepeatEveryWrap").hidden=!repeat;$("#taskRepeatEvery").required=repeat;
 $("#taskEditDate").required=custom||repeat;$("#taskEditTime").required=custom;
}
function renderTaskPhotos(){
 $("#taskPhotoList").innerHTML=taskEditorPhotos.map((a,i)=>`<div class="detail-row"><a href="${safe(validAttachmentUrl(a.fileUrl))}" target="_blank" rel="noopener noreferrer">${safe(a.title||"Photo")}</a><button type="button" class="text-button" data-remove-task-photo="${i}">Remove</button></div>`).join("");
 $("#taskPhotoUpload").disabled=taskEditorUploading||taskEditorPhotos.length>=5;
}
function renderTaskSubtasks(){
 $("#taskSubtaskList").innerHTML=taskEditorSubtasks.map((t,i)=>`<div class="detail-row"><input type="checkbox" data-task-subcheck="${i}" ${t.done?"checked":""}><span>${safe(t.title)}</span><button type="button" class="text-button" data-remove-task-sub="${i}">Remove</button></div>`).join("");
}
function openTaskEditor(task=null,prefill={}){
 if(taskEditorUploading)return;taskEditorId=task?.id||null;
 $("#taskEditorTitle").textContent=task?"Edit task":"New task";
 $("#taskEditTitle").value=task?.title||prefill.title||"";$("#taskEditDate").value=task?.date||prefill.date||"";$("#taskEditTime").value=task?.time||"";
 $("#taskUrgency").value=String(task?.urgency||0);$("#taskTags").value=(task?.tags||[]).join(", ");$("#taskListName").value=task?.list||"";$("#taskProject").value=task?.project||"";$("#taskGoal").value=task?.goal||prefill.goal||"";$("#taskGoalLink").innerHTML='<option value="">None</option>'+visionOptions(data.goals,task?.goalId||linkedGoal(task||{})?.id||prefill.goalId||"");$("#taskGoalLink").value=task?.goalId||linkedGoal(task||{})?.id||prefill.goalId||"";
 projectEditorOptions(task,prefill);$("#taskNotes").value=task?.notes||"";$("#taskReminderMode").value=task?.reminderMode||"default";$("#taskReminderMinutes").value=String(task?.reminderMinutes??0);
 $("#taskRepeat").value=task?.repeat||"none";$("#taskRepeatEvery").value=String(task?.repeatEvery||1);
 taskEditorPhotos=(task?.photos||[]).map(a=>({...a}));taskEditorSubtasks=(task?.subtasks||[]).map(t=>({...t}));$("#taskPhotoInput").value="";$("#taskPhotoStatus").textContent="";$("#taskSubtaskInput").value="";
 $("#taskListSuggestions").innerHTML=[...new Set(data.tasks.map(t=>t.list).filter(Boolean))].map(x=>`<option value="${safe(x)}"></option>`).join("");
 $("#taskGoalSuggestions").innerHTML=data.goals.map(g=>`<option value="${safe(g.title)}"></option>`).join("");
 renderTaskPhotos();renderTaskSubtasks();renderTaskScheduledBlocks(task);updateTaskEditorFields();$("#taskEditorDialog").showModal();
}
async function uploadTaskPhotos(){
 if(taskEditorUploading)return;const files=Array.from($("#taskPhotoInput").files||[]);
 if(!files.length){$("#taskPhotoStatus").textContent="Choose photo(s) first.";return}
 if(files.length+taskEditorPhotos.length>5||files.some(f=>f.size>5*1024*1024)){ $("#taskPhotoStatus").textContent="Up to 5 photos, each 5 MB or smaller.";return}
 if(!window.google?.accounts?.oauth2){$("#taskPhotoStatus").textContent="Google sign-in is still loading. Try again shortly.";return}
 taskEditorUploading=true;$("#saveTaskEditor").disabled=true;$("#closeTaskEditor").disabled=true;renderTaskPhotos();$("#taskPhotoStatus").textContent="Connecting to Google Drive…";
 try{const token=await requestDriveToken();for(const file of files){$("#taskPhotoStatus").textContent="Uploading "+file.name+"…";taskEditorPhotos.push(await uploadDriveFile(file,token));renderTaskPhotos()}$("#taskPhotoInput").value="";$("#taskPhotoStatus").textContent="Uploaded to your Drive. Save the task to keep the photo links."}
 catch(err){$("#taskPhotoStatus").textContent=err.message}
 finally{restoreCalendarToken();taskEditorUploading=false;$("#saveTaskEditor").disabled=false;$("#closeTaskEditor").disabled=false;renderTaskPhotos()}
}
function saveRichTask(schedule=false){
 if(taskEditorUploading)return;
 const existing=taskEditorId?data.tasks.find(t=>t.id===taskEditorId):null;
 if(taskEditorId&&!existing){alert("This task was deleted on another device.");return}
 const title=$("#taskEditTitle").value.trim(),date=$("#taskEditDate").value,time=$("#taskEditTime").value,reminderMode=$("#taskReminderMode").value,repeat=$("#taskRepeat").value;
 if(!title){alert("Enter a task name.");return}
 if(time&&!date){alert("Choose a due date for this time.");return}
 const repeatEvery=Number($("#taskRepeatEvery").value),reminderMinutes=Number($("#taskReminderMinutes").value);
 if(repeat!=="none"&&(!date||!Number.isInteger(repeatEvery)||repeatEvery<1||repeatEvery>365)){alert("Choose a due date and repeat interval from 1 to 365.");return}
 if(reminderMode==="custom"&&(!date||!time||!Number.isInteger(reminderMinutes)||reminderMinutes<0||reminderMinutes>40320)){alert("Choose a due date/time and reminder minutes from 0 to 40320.");return}
 const t={...(existing||{}),id:existing?.id||crypto.randomUUID(),title,date,time,done:!!existing?.done,createdAt:existing?.createdAt||Date.now(),urgency:Number($("#taskUrgency").value)||0,tags:[...new Set($("#taskTags").value.split(",").map(x=>x.trim().slice(0,40)).filter(Boolean))].slice(0,8),list:$("#taskListName").value.trim().slice(0,60),project:$("#taskProject").value.trim().slice(0,80),projectId:$("#taskProjectLink").value||"",goal:$("#taskGoal").value.trim().slice(0,80),goalId:$("#taskGoalLink").value||"",notes:$("#taskNotes").value.trim().slice(0,2000),repeat,repeatEvery:repeat==="none"?1:repeatEvery,repeatAnchor:existing?.date===date&&existing?.repeatAnchor||Number(date.slice(-2))||1,reminderMode,reminderMinutes:reminderMode==="custom"?reminderMinutes:0,photos:taskEditorPhotos,subtasks:taskEditorSubtasks};
 t.reminderAt=taskReminderAt(t);if(reminderMode==="custom"&&t.reminderAt<=Date.now()){if(!confirm("This reminder time is in the past. Save the task anyway?"))return}
 if(new Blob([JSON.stringify(t)]).size>15000){alert("Task details are too large. Shorten notes or remove some attachments.");return}
 if(existing)data.tasks[data.tasks.findIndex(x=>x.id===existing.id)]=t;else data.tasks.unshift(t);
 save();render();$("#taskEditorDialog").close();$("#taskInput").value="";$("#taskDate").value="";if(schedule)scheduleTaskOnCalendar(t);
}
$("#taskEditorForm").addEventListener("submit",e=>{e.preventDefault();saveRichTask()});
$("#closeTaskEditor").addEventListener("click",()=>$("#taskEditorDialog").close());
$("#taskEditorDialog").addEventListener("cancel",e=>{if(taskEditorUploading)e.preventDefault()});
$("#taskReminderMode").addEventListener("change",updateTaskEditorFields);$("#taskRepeat").addEventListener("change",updateTaskEditorFields);
$("#taskPhotoUpload").addEventListener("click",uploadTaskPhotos);$("#taskPhotoList").addEventListener("click",e=>{const b=e.target.closest("[data-remove-task-photo]");if(b&&!taskEditorUploading){taskEditorPhotos.splice(Number(b.dataset.removeTaskPhoto),1);renderTaskPhotos()}});
$("#taskAddSubtask").addEventListener("click",()=>{const title=$("#taskSubtaskInput").value.trim();if(title&&taskEditorSubtasks.length<20){taskEditorSubtasks.push({title:title.slice(0,120),done:false});$("#taskSubtaskInput").value="";renderTaskSubtasks()}});
$("#taskSubtaskInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#taskAddSubtask").click()}});
$("#taskSubtaskList").addEventListener("change",e=>{if(e.target.matches("[data-task-subcheck]"))taskEditorSubtasks[Number(e.target.dataset.taskSubcheck)].done=e.target.checked});
$("#taskSubtaskList").addEventListener("click",e=>{const b=e.target.closest("[data-remove-task-sub]");if(b){taskEditorSubtasks.splice(Number(b.dataset.removeTaskSub),1);renderTaskSubtasks()}});
$("#taskTagFilter").addEventListener("change",()=>{taskTagFilter=$("#taskTagFilter").value;render()});
$("#taskListFilter").addEventListener("change",()=>{taskListFilter=$("#taskListFilter").value;render()});

// Calendar blocks point to the synced personal task; they are not duplicated as tasks.
const TASK_LINK_PROP="mlhq.linkedTaskId";
let taskSchedulePendingId=null;
function linkedPersonalTaskId(event){return String(eventPrivate(event)[TASK_LINK_PROP]||"")}
function linkedPersonalTask(event){const id=linkedPersonalTaskId(event);return id?data.tasks.find(t=>t.id===id):null}
function linkedTaskIcon(event){const id=linkedPersonalTaskId(event);if(!id)return "";const t=linkedPersonalTask(event);return t?.done?"✓ ":"☐ "}
function linkedTaskClass(event){return linkedPersonalTask(event)?.done?" linked-task-complete":linkedPersonalTaskId(event)?" linked-task-block":""}
function linkedTaskControl(event,details=false){
 const id=linkedPersonalTaskId(event);if(!id)return "";const task=linkedPersonalTask(event);
 if(!task)return details?'<section class="linked-personal-task"><h3>Linked task</h3><p>Task unavailable on this device. Sync Tasks to check whether it is still present.</p></section>':"";
 const control=`<label class="linked-task-control"><input type="checkbox" data-linked-personal-task="${safe(id)}" ${task.done?"checked":""}><span>${details?safe(task.title):"Task "+(task.done?"completed":"not completed")}</span></label>`;
 return details?`<section class="linked-personal-task"><h3>Linked task</h3>${control}<p class="fine-print">Completing here also updates Tasks on your synced devices.</p></section>`:control;
}
function refreshTaskLinkedCalendar(){
 if(eventsLoaded&&accessToken)renderCalendar();
 if(detailEvent&&linkedPersonalTaskId(detailEvent)&&!detailBusy)renderEventDetails(detailEvent);
}
function scheduleTaskOnCalendar(task){
 if(!accessToken){alert("Connect Google Calendar first, then open the task and choose Save & schedule.");return}
 const basis=task.date?new Date(task.date+"T"+(task.time||"09:00")+":00"):new Date();
 if(!task.date){basis.setSeconds(0,0);basis.setMinutes(Math.ceil(basis.getMinutes()/15)*15)}
 const end=new Date(basis.getTime()+30*60000);
 openEventDialog(basis);taskSchedulePendingId=task.id;
 $("#eventDialogTitle").textContent="Schedule task";$("#eventTitle").value=task.title.slice(0,120);
 $("#eventDate").value=dateKey(basis);$("#eventEndDate").value=dateKey(end);$("#eventStart").value=localTime(basis);$("#eventEnd").value=localTime(end);
 $("#eventRepeat").value="none";$("#repeatFieldset").hidden=true;syncRepeatFields();$("#eventEditNote").textContent="This calendar block is linked to your task. Adjust the date, start, end and calendar, then save. The task's deadline stays separate.";
 $("#eventAllDay").checked=false;syncTimeFields();lastFormStart=dateKey(basis);updateTravelPreview();
}
function recordTaskCalendarBlock(taskId,calendarId,event,resource){
 const task=data.tasks.find(t=>t.id===taskId);if(!task||!event?.id)return;
 const ref={calendarId,eventId:event.id,start:event.start?.dateTime||event.start?.date||resource.start?.dateTime||resource.start?.date||"",end:event.end?.dateTime||event.end?.date||resource.end?.dateTime||resource.end?.date||"",summary:event.summary||resource.summary||task.title};
 const prior=(task.schedule||[]).find(r=>r.calendarId===calendarId&&r.eventId===ref.eventId);if(prior){ref.start=ref.start||prior.start;ref.end=ref.end||prior.end}
 task.schedule=[...(task.schedule||[]).filter(r=>!(r.calendarId===calendarId&&r.eventId===ref.eventId)),ref];save();render();
}
function removeTaskCalendarBlock(event){
 const id=linkedPersonalTaskId(event),task=data.tasks.find(t=>t.id===id);if(!task)return;
 task.schedule=(task.schedule||[]).filter(r=>!(r.calendarId===eventCalendarId(event)&&r.eventId===event.id));save();render();
}
function renderTaskScheduledBlocks(task){
 const refs=task?.schedule||[];
 $("#taskScheduleList").innerHTML=refs.length?refs.map((r,i)=>`<div class="detail-row"><span>${safe(r.start?new Date(r.start).toLocaleString():"Scheduled block")}</span><button type="button" class="text-button" data-open-task-block="${i}">Open</button></div>`).join(""):'<p class="fine-print">No calendar time reserved yet.</p>';
 $("#taskScheduleBtn").disabled=!accessToken;
}
async function openTaskScheduledBlock(index){
 const task=data.tasks.find(t=>t.id===taskEditorId),ref=task?.schedule?.[index];if(!ref||!accessToken)return;
 try{const result=(await calendarClient().events.get({calendarId:ref.calendarId,eventId:ref.eventId})).result;if(!result?.id||result.status==="cancelled")throw Error("Scheduled block was removed.");$("#taskEditorDialog").close();await openEventDetails({...result,_calendarId:ref.calendarId})}
 catch(err){alert("Could not open scheduled block: "+googleErrorText(err))}
}
$("#taskScheduleBtn").addEventListener("click",()=>{if($("#taskEditorForm").reportValidity())saveRichTask(true)});
$("#taskScheduleList").addEventListener("click",e=>{const b=e.target.closest("[data-open-task-block]");if(b)openTaskScheduledBlock(Number(b.dataset.openTaskBlock))});
document.addEventListener("change",e=>{if(e.target.matches("[data-linked-personal-task]"))completeRichTask(e.target.dataset.linkedPersonalTask,e.target.checked)});

// Optional private task synchronization. This does not subscribe the computer to push notifications.
const TASK_CLOUD_PREF="myLifeHQ.taskCloud.v1", TASK_RECORD_KEY="myLifeHQ.taskRecords.v1", TASK_ACTOR_KEY="myLifeHQ.taskActor.v1";
const taskCloudDefaults=()=>({url:"",secret:"",enabled:false,lastSync:0});
let taskCloud=taskCloudDefaults(),taskRecords=new Map(),taskDirty=new Set(),taskActor="",taskCloudBusy=false,taskCloudTimer=null,taskCloudAgain=false,taskSyncStatus="";
try{taskCloud={...taskCloudDefaults(),...JSON.parse(localStorage.getItem(TASK_CLOUD_PREF)||"{}")};taskActor=localStorage.getItem(TASK_ACTOR_KEY)||crypto.randomUUID();localStorage.setItem(TASK_ACTOR_KEY,taskActor);
 const stored=JSON.parse(localStorage.getItem(TASK_RECORD_KEY)||"{}");taskRecords=new Map((stored.records||[]).map(r=>[r.id,r]));taskDirty=new Set(stored.dirty||[]);
}catch{taskActor=crypto.randomUUID()}
function persistTaskRecords(){localStorage.setItem(TASK_RECORD_KEY,JSON.stringify({records:[...taskRecords.values()],dirty:[...taskDirty]}))}
function persistTaskCloud(){localStorage.setItem(TASK_CLOUD_PREF,JSON.stringify(taskCloud))}
function taskVersionCompare(a,b){if(!b)return 1;if(a.rev!==b.rev)return a.rev-b.rev;return a.actor>b.actor?1:a.actor<b.actor?-1:0}
function makeTaskRecord(id,task){const prev=taskRecords.get(id);return {id,rev:Math.max(Date.now(),(prev?.rev||0)+1),actor:taskActor,deleted:task===null,task:task===null?null:JSON.parse(JSON.stringify(task))}}
function reconcileTasks({allowDeletes=true}={}){
 let changed=false;const localIds=new Set();
 for(const task of data.tasks){if(!task?.id||!task.title)continue;task.date=typeof task.date==="string"?task.date:"";task.done=!!task.done;localIds.add(task.id);
 const prev=taskRecords.get(task.id);if(!prev||prev.deleted||JSON.stringify(prev.task)!==JSON.stringify(task)){taskRecords.set(task.id,makeTaskRecord(task.id,task));taskDirty.add(task.id);changed=true}}
 if(allowDeletes)for(const [id,prev] of taskRecords)if(!localIds.has(id)&&!prev.deleted){taskRecords.set(id,makeTaskRecord(id,null));taskDirty.add(id);changed=true}
 if(changed){persistTaskRecords();queueTaskCloudSync(true)}
}
function mergeTaskRecord(remote){
 if(!remote||typeof remote.id!=="string"||!Number.isSafeInteger(remote.rev)||typeof remote.actor!=="string"||typeof remote.deleted!=="boolean")return false;
 if(!remote.deleted&&(!remote.task||remote.task.id!==remote.id||!remote.task.title))return false;
 const local=taskRecords.get(remote.id);
 if(taskVersionCompare(remote,local)>0){taskRecords.set(remote.id,remote);taskDirty.delete(remote.id);return true}
 return false;
}
function projectSyncedTasks(){
 const existingOrder=new Map(data.tasks.map((t,i)=>[t.id,i]));
 data.tasks=[...taskRecords.values()].filter(r=>!r.deleted&&r.task).sort((a,b)=>{
 const ai=existingOrder.get(a.id),bi=existingOrder.get(b.id);
 if(ai!==undefined&&bi!==undefined)return ai-bi;if(ai!==undefined)return 1;if(bi!==undefined)return -1;return b.rev-a.rev
 }).map(r=>JSON.parse(JSON.stringify(r.task)));
 localStorage.setItem(KEY,JSON.stringify(data));persistTaskRecords();notificationTaskChange();render();refreshTaskLinkedCalendar();
}
function setTaskSyncStatus(message){taskSyncStatus=message;$("#taskCloudStatus").textContent=message;$("#taskSyncBadge").textContent=taskCloud.enabled?(taskCloudBusy?"Syncing…":"Cloud sync on"):"Local only"}
function updateTaskSyncButtons(){
 $("#taskCloudConnectBtn").disabled=taskCloudBusy||taskCloud.enabled;$("#taskCloudSyncBtn").disabled=taskCloudBusy||!taskCloud.enabled;$("#taskCloudDisconnectBtn").disabled=taskCloudBusy||!taskCloud.enabled;
 $("#taskCloudUrl").disabled=taskCloud.enabled||taskCloudBusy;$("#taskCloudSecret").disabled=taskCloud.enabled||taskCloudBusy;
 $("#taskCloudLastSync").textContent=taskCloud.lastSync?"Last synced "+new Date(taskCloud.lastSync).toLocaleString():"Not synced yet";
 $("#taskSyncBadge").textContent=taskCloud.enabled?(taskCloudBusy?"Syncing…":"Cloud sync on"):"Local only";
}
function openTaskCloud(){
 $("#settingsDialog").close();$("#taskCloudUrl").value=taskCloud.url||pushPrefs.url||"";$("#taskCloudSecret").value=taskCloud.secret||pushPrefs.secret||"";
 updateTaskSyncButtons();setTaskSyncStatus(taskSyncStatus|| (taskCloud.enabled?"Connected to your private task database.":"Connect the same Worker on your iPhone and computer."));$("#taskCloudDialog").showModal();
}
async function connectTaskCloud(){
 if(taskCloudBusy||taskCloud.enabled)return;
 const config={url:validPushUrl($("#taskCloudUrl").value),secret:$("#taskCloudSecret").value.trim()};
 if(!config.url||config.secret.length<32){setTaskSyncStatus("Enter your Cloudflare Worker URL and private pairing key.");return}
 taskCloudBusy=true;updateTaskSyncButtons();setTaskSyncStatus("Connecting to your private task database…");
 try{
 await pushApi("/tasks/setup",{},config);
 taskCloud={...taskCloud,...config,enabled:true,lastSync:0};
 // On first connection or reconnect, submit local records. Existing remote tasks are merged, never replaced.
 for(const id of taskRecords.keys())taskDirty.add(id);persistTaskRecords();persistTaskCloud();
 }catch(err){setTaskSyncStatus("Could not connect: "+err.message)}
 finally{taskCloudBusy=false;updateTaskSyncButtons()}
 if(taskCloud.enabled){await syncTaskCloud();queueVisionSync(true)}
}
async function syncTaskCloud(){
 if(!taskCloud.enabled)return;if(taskCloudBusy){taskCloudAgain=true;return}
 taskCloudBusy=true;updateTaskSyncButtons();setTaskSyncStatus("Syncing tasks…");
 try{
 const config={...taskCloud},dirty=[...taskDirty].map(id=>taskRecords.get(id)).filter(Boolean);
 for(let i=0;i<dirty.length;i+=10){const batch=dirty.slice(i,i+10);await pushApi("/tasks/push",{records:batch},config);
 for(const r of batch){const current=taskRecords.get(r.id);if(current&&taskVersionCompare(current,r)===0)taskDirty.delete(r.id)}persistTaskRecords()}
 let changed=false,after="",pages=0;
 do{const result=await pushApi("/tasks/pull",{after},config);if(!Array.isArray(result.records))throw Error("Invalid response from task database.");
 for(const record of result.records)if(mergeTaskRecord(record))changed=true;
 if(result.next&&result.next===after)throw Error("Task database cursor did not advance.");after=result.next||"";if(++pages>100)throw Error("Task database exceeds the current 10,000 record sync limit.");
 // Persist page merges even if a future page fails.
 persistTaskRecords();if(changed){projectSyncedTasks();changed=false}
 }while(after);
 taskCloud.lastSync=Date.now();persistTaskCloud();setTaskSyncStatus("Tasks are up to date on this device. Edits save offline and sync when connected.");
 }catch(err){setTaskSyncStatus("Sync paused. Your local tasks are safe. "+err.message)}
 finally{taskCloudBusy=false;updateTaskSyncButtons();if(taskCloudAgain){taskCloudAgain=false;queueTaskCloudSync(true)}}
}
function queueTaskCloudSync(force=false){
 if(!taskCloud.enabled)return;if(!force&&Date.now()-taskCloud.lastSync<60000)return;
 if(taskCloudBusy){taskCloudAgain=true;return}
 if(taskCloudTimer)clearTimeout(taskCloudTimer);
 taskCloudTimer=setTimeout(()=>{taskCloudTimer=null;syncTaskCloud()},force?500:1200);
}
function disconnectTaskCloud(){
 if(taskCloudBusy||!taskCloud.enabled)return;
 if(!confirm("Disconnect task syncing on this device? Your local and cloud tasks will be kept."))return;
 taskCloud.enabled=false;taskCloud.secret="";persistTaskCloud();setTaskSyncStatus("Sync disconnected. Your tasks are still saved locally.");updateTaskSyncButtons();
}
function clearLocalAppData(){
 // Clearing the device's notes/goals does not delete private cloud tasks. Individual task deletion syncs normally.
 if(taskCloud.url){data.notes="";localStorage.setItem(KEY,JSON.stringify(data));notificationTaskChange();return}
 data={tasks:[],goals:[],visionBoard:[],projects:[],notes:""};for(const [id,r] of visionRecords)if(!r.deleted){visionRecords.set(id,visionRecord(null,id));visionDirty.add(id)}visionPersist();save();
}
$("#openTaskCloud").addEventListener("click",openTaskCloud);
$("#taskSyncBadge").addEventListener("click",openTaskCloud);
$("#closeTaskCloud").addEventListener("click",()=>$("#taskCloudDialog").close());
$("#taskCloudConnectBtn").addEventListener("click",connectTaskCloud);
$("#taskCloudSyncBtn").addEventListener("click",()=>syncTaskCloud());
$("#taskCloudDisconnectBtn").addEventListener("click",disconnectTaskCloud);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)queueTaskCloudSync(true)});
setInterval(()=>{if(!document.hidden)queueTaskCloudSync()},60000);
// Local-first goal and vision records. Synced through the existing private task connection.
const VISION_RECORD_KEY="myLifeHQ.visionRecords.v1";
const GOAL_CATEGORIES=["Career","Money","Education","Health & wellness","Travel","Lifestyle","Personal development","Relationships","Home","Experiences & hobbies"];
let visionRecords=new Map(),visionDirty=new Set(),visionBusy=false,visionTimer=null,visionAgain=false,visionTab="goals",goalEditorId=null,goalDetailId=null,goalMilestones=[],boardEditorId=null,boardImage="",boardPhotoBusy=false;
data.projects=Array.isArray(data.projects)?data.projects:[];data.goals=Array.isArray(data.goals)?data.goals:[];data.visionBoard=Array.isArray(data.visionBoard)?data.visionBoard:[];
try{const x=JSON.parse(localStorage.getItem(VISION_RECORD_KEY)||"{}");visionRecords=new Map((x.records||[]).map(r=>[r.id,r]));visionDirty=new Set(x.dirty||[])}catch{}
function visionPersist(){localStorage.setItem(VISION_RECORD_KEY,JSON.stringify({records:[...visionRecords.values()],dirty:[...visionDirty]}))}
function visionRecord(v,id=v?.id){const prev=visionRecords.get(id);return {id,rev:Math.max(Date.now(),(prev?.rev||0)+1),actor:taskActor,deleted:!v,item:v?JSON.parse(JSON.stringify(v)):null}}
function visionNormalize(v,kind){return {...v,id:v.id||crypto.randomUUID(),kind,category:GOAL_CATEGORIES.includes(v.category)?v.category:"Personal development"}}
function visionProject(){
 const live=[...visionRecords.values()].filter(r=>!r.deleted&&r.item).sort((a,b)=>(b.item.createdAt||0)-(a.item.createdAt||0)||b.rev-a.rev).map(r=>JSON.parse(JSON.stringify(r.item)));
 data.goals=live.filter(v=>v.kind==="goal");data.visionBoard=live.filter(v=>v.kind==="board");data.projects=live.filter(v=>v.kind==="project");
 localStorage.setItem(KEY,JSON.stringify(data));visionPersist();
}
function visionCommit(v,id=v?.id){
 if(v&&JSON.stringify(v).length>70000)throw Error("Too much information for one record. Shorten notes or remove an attachment.");
 const prev=visionRecords.get(id),wasDirty=visionDirty.has(id);visionRecords.set(id,visionRecord(v,id));visionDirty.add(id);
 try{visionProject()}catch(e){if(prev)visionRecords.set(id,prev);else visionRecords.delete(id);if(!wasDirty)visionDirty.delete(id);try{visionProject()}catch{}throw Error("Device storage is full. Remove some images before saving.")}
 queueVisionSync(true);render();if(goalDetailId&&$("#goalDetailsDialog").open)renderGoalDetails();
}
function visionMerge(r){
 if(!r||typeof r.id!=="string"||!Number.isSafeInteger(r.rev)||typeof r.actor!=="string"||typeof r.deleted!=="boolean"||(!r.deleted&&(!r.item||r.item.id!==r.id||!["goal","board","project"].includes(r.item.kind))))return false;
 if(taskVersionCompare(r,visionRecords.get(r.id))>0){visionRecords.set(r.id,r);visionDirty.delete(r.id);return true}return false;
}
function visionStatus(s){$("#visionSyncStatus").textContent=s;$("#visionSyncBtn").disabled=visionBusy||!taskCloud.enabled}
async function syncVisionCloud(){
 if(!taskCloud.enabled){visionStatus("Stored on this device · connect task sync to sync goals");return}
 if(visionBusy){visionAgain=true;return}visionBusy=true;visionStatus("Syncing goals & vision…");
 try{
 const config={...taskCloud},dirty=[...visionDirty].map(id=>visionRecords.get(id)).filter(Boolean);
 for(let i=0;i<dirty.length;i+=3){const batch=dirty.slice(i,i+3);await pushApi("/vision/push",{records:batch},config);for(const r of batch)if(taskVersionCompare(visionRecords.get(r.id),r)===0)visionDirty.delete(r.id);visionPersist()}
 let after="",pages=0;const known=[...visionRecords.values()].slice(0,1000).map(({id,rev,actor})=>({id,rev,actor}));do{const r=await pushApi("/vision/pull",{after,known},config);if(!Array.isArray(r.records))throw Error("Invalid vision response");let changed=false;for(const item of r.records)if(visionMerge(item))changed=true;if(changed)visionProject();if(r.next&&r.next===after)throw Error("Vision sync cursor did not advance");after=r.next||"";if(++pages>100)throw Error("Vision sync record limit reached")}while(after);
 render();if(goalDetailId&&$("#goalDetailsDialog").open)renderGoalDetails();visionStatus("Synced "+new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}));
 }catch(e){visionStatus("Sync paused · local changes kept: "+e.message)}
 finally{visionBusy=false;$("#visionSyncBtn").disabled=!taskCloud.enabled;if(visionAgain){visionAgain=false;queueVisionSync(true)}}
}
function queueVisionSync(force=false){if(!taskCloud.enabled)return;if(visionBusy){visionAgain=true;return}if(visionTimer){if(!force)return;clearTimeout(visionTimer)}visionTimer=setTimeout(()=>{visionTimer=null;syncVisionCloud()},force?500:1000)}
function linkedGoal(task){const pg=projectGoal(linkedProject(task));if(pg)return pg;if(task.goalId)return data.goals.find(g=>g.id===task.goalId)||null;const candidates=data.goals.filter(g=>g.title===task.goal);return candidates.length===1?candidates[0]:null}
function goalTasks(g){return data.tasks.filter(t=>linkedGoal(t)?.id===g.id)}
function goalProgress(g){return workspaceProgress(g)}
function goalStatus(g){return g.status||"active"}
function goalPeriod(g){return ({yearly:"Yearly",quarterly:"Quarterly",monthly:"Monthly",longterm:"Long-term",unspecified:"No timeframe"})[g.period||"unspecified"]||"No timeframe"}
function visionOptions(items,selected=""){return items.map(x=>'<option value="'+safe(x.id)+'" '+(x.id===selected?"selected":"")+'>'+safe(x.title)+'</option>').join("")}
function validVisionImage(v){return typeof v==="string"&&v.length<=45000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)?v:""}
function renderVision(){
 const cats=["All",...GOAL_CATEGORIES];$("#categoryPills").innerHTML=cats.map(c=>'<button class="pill '+(category===c?"active":"")+'" data-category="'+safe(c)+'">'+safe(c)+'</button>').join("");
 const active=data.goals.filter(g=>goalStatus(g)==="active");$("#goalCount").textContent=active.length;$("#visionActiveCount").textContent=active.length;$("#visionDoneCount").textContent=data.goals.filter(g=>goalStatus(g)==="completed").length;$("#visionAvgProgress").textContent=(active.length?Math.round(active.reduce((s,g)=>s+goalProgress(g),0)/active.length):0)+"%";
 const period=$("#goalPeriodFilter").value||"all",status=$("#goalStatusFilter").value||"all";
 const goals=data.goals.filter(g=>(category==="All"||g.category===category)&&(period==="all"||(g.period||"unspecified")===period)&&(status==="all"||goalStatus(g)===status));
 $("#goalGrid").className=goals.length?"goal-grid vision-masonry":"goal-grid empty-state";
 $("#goalGrid").innerHTML=goals.length?goals.map(g=>visualWorkspaceCard(g)).join(""):"No goals match these filters.";
 const bc=$("#boardCategoryFilter").value||"all",board=data.visionBoard.filter(v=>bc==="all"||v.category===bc);
 $("#visionBoardGrid").innerHTML=board.length?board.map(v=>{const img=validVisionImage(v.image),g=data.goals.find(g=>g.id===v.goalId);return '<button type="button" class="vision-board-card '+(img?"":"no-image")+'" data-board-id="'+safe(v.id)+'">'+(img?'<img src="'+img+'" alt="'+safe(v.title)+'" loading="lazy">':"")+'<div class="vision-board-text"><small>'+safe(v.category)+'</small><strong>'+safe(v.title)+'</strong>'+(v.caption?'<small>'+safe(v.caption)+'</small>':"")+(g?'<small>Goal: '+safe(g.title)+'</small>':"")+'</div></button>'}).join(""):'<p class="fine-print">Add pictures, affirmations or ideas to your vision board.</p>';
}
function setVisionTab(tab){visionTab=tab;$("#goalTrackerPanel").hidden=tab!=="goals";$("#visionBoardPanel").hidden=tab!=="board";$("#showGoalTracker").setAttribute("aria-pressed",String(tab==="goals"));$("#showVisionBoard").setAttribute("aria-pressed",String(tab==="board"));renderVision()}
function openGoalEditor(g=null,parent=null){
 workspaceEditorKind=g?.kind==="project"||parent?"project":"goal";workspaceParentId=g?.goalId||parent?.id||"";workspaceAttachments=(g?.attachments||[]).map(a=>({...a}));$("#goalWorkspaceNotes").value=g?.notes||"";$("#goalAttachmentInput").value="";$("#goalAttachmentStatus").textContent="";$("#goalPeriodWrap").hidden=workspaceEditorKind==="project";$("#goalSaveBtn").textContent="Save "+workspaceEditorKind;renderWorkspaceAttachmentEditor();
 goalEditorId=g?.id||null;initCoverEditor(g);$("#goalEditorTitle").textContent=(g?"Edit ":"Add ")+workspaceEditorKind;$("#goalTitle").value=g?.title||"";$("#goalCategory").innerHTML=GOAL_CATEGORIES.map(c=>'<option>'+safe(c)+'</option>').join("");$("#goalCategory").value=g?.category||parent?.category||"Personal development";
 for(const [id,val] of Object.entries({goalPeriod:g?.period||"unspecified",goalStartDate:g?.startDate||"",goalTargetDate:g?.targetDate||"",goalStatus:g?.status||"active",goalWhy:g?.why||"",goalNext:g?.next||"",goalProgressMode:g?.progressMode||"auto",goalManual:g?.manualProgress||0}))$("#"+id).value=String(val);
 goalMilestones=(g?.milestones||[]).map(m=>({...m}));$("#goalMilestoneTitle").value="";$("#goalMilestoneDate").value="";$("#goalEditorStatus").textContent="";renderMilestoneEditor();$("#goalManualWrap").hidden=$("#goalProgressMode").value!=="manual";$("#goalDialog").showModal();
}
function renderMilestoneEditor(){$("#goalMilestoneList").innerHTML=goalMilestones.map((m,i)=>'<div class="goal-milestone-row"><input type="checkbox" data-goal-ms-check="'+i+'" '+(m.done?"checked":"")+' aria-label="Complete milestone"><span>'+safe(m.title)+(m.date?'<small>'+safe(dateLabel(m.date))+'</small>':"")+'</span><button type="button" class="text-button" data-goal-ms-remove="'+i+'">Remove</button></div>').join("")}
function saveGoalEditor(){
 if(workspaceUploading||coverPhotoBusy)return;
 const title=$("#goalTitle").value.trim(),startDate=$("#goalStartDate").value,targetDate=$("#goalTargetDate").value;if(!title)return;
 if(startDate&&targetDate&&targetDate<startDate){$("#goalEditorStatus").textContent="Target date must be on or after the start date.";return}
 const old=[...data.goals,...data.projects].find(g=>g.id===goalEditorId),g={...(old||{}),id:old?.id||crypto.randomUUID(),kind:workspaceEditorKind,...(workspaceEditorKind==="project"?{goalId:workspaceParentId}:{}),notes:$("#goalWorkspaceNotes").value.trim(),attachments:workspaceAttachments,...workspaceCoverFields(),title,category:$("#goalCategory").value,period:$("#goalPeriod").value,startDate,targetDate,status:$("#goalStatus").value,why:$("#goalWhy").value.trim(),next:$("#goalNext").value.trim(),progressMode:$("#goalProgressMode").value,manualProgress:Math.max(0,Math.min(100,Number($("#goalManual").value)||0)),milestones:goalMilestones,createdAt:old?.createdAt||Date.now()};
 // Convert legacy name-only task links before a rename, without modifying unrelated duplicate goals.
 if(old&&old.title!==g.title){for(const t of data.tasks){if(g.kind==="goal"&&linkedGoal(t)?.id===old.id){t.goalId=g.id;t.goal=g.title}else if(g.kind==="project"&&linkedProject(t)?.id===old.id){t.projectId=g.id;t.project=g.title}}save()}
 try{visionCommit(g);$("#goalDialog").close();goalDetailId=g.kind==="project"?g.goalId:g.id;detailProjectId=g.kind==="project"?g.id:null;workspaceTab="overview";renderGoalDetails();$("#goalDetailsDialog").showModal()}catch(e){$("#goalEditorStatus").textContent=e.message}
}
function renderGoalDetails(){
 const w=currentWorkspace();if(!w){$("#goalDetailsDialog").close();return}
 $("#goalDetailsTitle").textContent=w.title;const isProject=w.kind==="project";
 $("#workspaceBreadcrumb").innerHTML=isProject?'<button class="text-button" type="button" data-back-goal>‹ '+safe(projectGoal(w)?.title||"Goal")+'</button>':"";
 $("#workspaceProjectsTab").hidden=isProject;$("#goalCreateProjectBtn").hidden=isProject;$("#goalAddImageBtn").hidden=isProject;
 if(isProject&&workspaceTab==="projects")workspaceTab="overview";
 $$("#workspaceTabs [data-workspace-tab]").forEach(b=>b.classList.toggle("active",b.dataset.workspaceTab===workspaceTab));
 $("#goalDeleteBtn").textContent="Delete "+(isProject?"project":"goal");$("#goalEditBtn").textContent="Edit "+(isProject?"project":"goal");
 $("#goalDetailsBody").innerHTML=workspaceTab==="board"?renderWorkspaceBoard(w):workspaceTab==="timeline"?renderWorkspaceTimeline(w):workspaceTab==="projects"?renderWorkspaceProjects(w):renderWorkspaceOverview(w);
}
function showGoalDetails(id){goalDetailId=id;detailProjectId=null;workspaceTab="overview";renderGoalDetails();$("#goalDetailsDialog").showModal()}
function previewBoardImage(){const img=validVisionImage(boardImage);$("#visionCardPreview").innerHTML=img?'<img src="'+img+'" alt="Image preview">':"";$("#visionRemoveImage").hidden=!img}
function openBoardEditor(v=null,goal=null){
 boardEditorId=v?.id||null;boardImage=v?.image||"";$("#visionCardTitleHeading").textContent=v?"Edit vision card":"Add vision card";$("#visionCardTitle").value=v?.title||"";$("#visionCardCategory").innerHTML=GOAL_CATEGORIES.map(c=>'<option>'+safe(c)+'</option>').join("");$("#visionCardCategory").value=v?.category||goal?.category||"Personal development";$("#visionCardGoal").innerHTML='<option value="">None</option>'+visionOptions(data.goals,v?.goalId||goal?.id||"");$("#visionCardGoal").value=v?.goalId||goal?.id||"";$("#visionCardCaption").value=v?.caption||"";$("#visionCardPhoto").value="";$("#visionCardStatus").textContent="";$("#visionDeleteCard").hidden=!v;previewBoardImage();$("#visionCardDialog").showModal();
}
async function compressVisionPhoto(file){
 if(!file||!file.type.startsWith("image/")||file.size>15*1024*1024)throw Error("Choose an image smaller than 15 MB.");
 const url=URL.createObjectURL(file);
 try{const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("This image cannot be read. Try a JPG or PNG."));img.src=url});
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("Image compression is unavailable.");
 for(let size=560;size>=160;size=Math.floor(size*.75)){const scale=Math.min(1,size/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.8,.6,.4]){const encoded=canvas.toDataURL("image/jpeg",q);if(validVisionImage(encoded))return encoded}}
 throw Error("Image could not be compressed enough. Try a smaller photo.");
 }finally{URL.revokeObjectURL(url)}
}
$("#showGoalTracker").addEventListener("click",()=>setVisionTab("goals"));$("#showVisionBoard").addEventListener("click",()=>setVisionTab("board"));
$("#visionSyncBtn").addEventListener("click",syncVisionCloud);for(const id of ["goalPeriodFilter","goalStatusFilter","boardCategoryFilter"])$("#"+id).addEventListener("change",renderVision);
$("#boardCategoryFilter").innerHTML='<option value="all">All categories</option>'+GOAL_CATEGORIES.map(c=>'<option>'+safe(c)+'</option>').join("");
$("#addGoalBtn").addEventListener("click",()=>openGoalEditor());$("#closeGoalEditor").addEventListener("click",()=>{if(!workspaceUploading&&!coverPhotoBusy)$("#goalDialog").close()});$("#goalForm").addEventListener("submit",e=>{e.preventDefault();saveGoalEditor()});
$("#goalProgressMode").addEventListener("change",()=>$("#goalManualWrap").hidden=$("#goalProgressMode").value!=="manual");
$("#goalAddMilestone").addEventListener("click",()=>{const title=$("#goalMilestoneTitle").value.trim();if(!title||goalMilestones.length>=30)return;goalMilestones.push({id:crypto.randomUUID(),title,date:$("#goalMilestoneDate").value,done:false});$("#goalMilestoneTitle").value="";$("#goalMilestoneDate").value="";renderMilestoneEditor()});
$("#goalMilestoneList").addEventListener("click",e=>{const b=e.target.closest("[data-goal-ms-remove]");if(b){goalMilestones.splice(Number(b.dataset.goalMsRemove),1);renderMilestoneEditor()}});
$("#goalMilestoneList").addEventListener("change",e=>{if(e.target.matches("[data-goal-ms-check]"))goalMilestones[Number(e.target.dataset.goalMsCheck)].done=e.target.checked});
$("#goalGrid").addEventListener("click",e=>{const b=e.target.closest("[data-goal-id]");if(b)showGoalDetails(b.dataset.goalId)});
$("#closeGoalDetails").addEventListener("click",()=>$("#goalDetailsDialog").close());
$("#goalEditBtn").addEventListener("click",()=>{const w=currentWorkspace();if(w){$("#goalDetailsDialog").close();openGoalEditor(w)}});
$("#goalAddTaskBtn").addEventListener("click",()=>{const w=currentWorkspace();if(w){const g=w.kind==="project"?projectGoal(w):w;$("#goalDetailsDialog").close();openTaskEditor(null,{goalId:g?.id,goal:g?.title,projectId:w.kind==="project"?w.id:""})}});
$("#goalAddImageBtn").addEventListener("click",()=>{const g=data.goals.find(g=>g.id===goalDetailId);if(g){$("#goalDetailsDialog").close();openBoardEditor(null,g)}});
$("#goalDeleteBtn").addEventListener("click",()=>{const w=currentWorkspace();if(!w)return;if(w.kind!=="project"&&data.projects.some(p=>p.goalId===w.id)){alert("Delete the projects within this goal first. Linked tasks and vision cards will be kept.");return}if(confirm("Delete this "+(w.kind==="project"?"project":"goal")+" on all synced devices? Linked tasks and uploaded files are kept.")){try{if(w.kind==="project"){const g=projectGoal(w);for(const t of projectTasks(w)){t.projectId="";t.project="";if(g){t.goalId=g.id;t.goal=g.title}}save()}visionCommit(null,w.id);detailProjectId=null;$("#goalDetailsDialog").close()}catch(e){alert(e.message)}}});
$("#goalDetailsBody").addEventListener("change",e=>{const w=currentWorkspace();if(!w)return;if(e.target.matches("[data-goal-detail-ms]")){const m=(w.milestones||[]).map(x=>({...x}));if(m[Number(e.target.dataset.goalDetailMs)]){m[Number(e.target.dataset.goalDetailMs)].done=e.target.checked;visionCommit({...w,milestones:m})}}else if(e.target.matches("[data-goal-task]")){completeRichTask(e.target.dataset.goalTask,e.target.checked);renderGoalDetails()}else if(e.target.matches("[data-workspace-status]")){changeBoardStatus(e.target.dataset.workspaceStatus,e.target.value);renderGoalDetails()}});
$("#goalDetailsBody").addEventListener("click",e=>{const b=e.target.closest("[data-board-id],[data-edit-task],[data-open-workspace-project],[data-dependency-task],[data-schedule-workspace-task]");if(!b)return;if(b.dataset.openWorkspaceProject){detailProjectId=b.dataset.openWorkspaceProject;workspaceTab="overview";renderGoalDetails();return}if(b.dataset.dependencyTask){const t=data.tasks.find(t=>t.id===b.dataset.dependencyTask);if(t)openDependencies(t);return}if(b.dataset.scheduleWorkspaceTask){const t=data.tasks.find(t=>t.id===b.dataset.scheduleWorkspaceTask);if(t){if(!accessToken){alert("Connect Google Calendar first.");return}$("#goalDetailsDialog").close();scheduleTaskOnCalendar(t)}return}$("#goalDetailsDialog").close();if(b.dataset.boardId){const v=data.visionBoard.find(v=>v.id===b.dataset.boardId);if(v)openBoardEditor(v)}});
$("#addVisionCardBtn").addEventListener("click",()=>openBoardEditor());$("#visionBoardGrid").addEventListener("click",e=>{const b=e.target.closest("[data-board-id]");const v=b&&data.visionBoard.find(v=>v.id===b.dataset.boardId);if(v)openBoardEditor(v)});
$("#closeVisionCard").addEventListener("click",()=>{if(!boardPhotoBusy)$("#visionCardDialog").close()});$("#visionRemoveImage").addEventListener("click",()=>{boardImage="";previewBoardImage()});
$("#visionCardPhoto").addEventListener("change",async()=>{const file=$("#visionCardPhoto").files?.[0];if(!file)return;boardPhotoBusy=true;$("#visionSaveCard").disabled=true;$("#visionCardStatus").textContent="Compressing photo…";try{boardImage=await compressVisionPhoto(file);previewBoardImage();$("#visionCardStatus").textContent="Photo ready. Save to sync."}catch(e){$("#visionCardStatus").textContent=e.message}finally{boardPhotoBusy=false;$("#visionSaveCard").disabled=false}});
$("#visionCardForm").addEventListener("submit",e=>{e.preventDefault();if(boardPhotoBusy)return;const title=$("#visionCardTitle").value.trim(),old=data.visionBoard.find(v=>v.id===boardEditorId);if(!title)return;
 if(boardImage&&!old?.image&&visionPhotoCount()>=30){$("#visionCardStatus").textContent="30 private photos are currently supported across your goals, projects and vision board. Remove a photo or save a text card.";return}
 try{visionCommit({id:old?.id||crypto.randomUUID(),kind:"board",title,category:$("#visionCardCategory").value,goalId:$("#visionCardGoal").value,caption:$("#visionCardCaption").value.trim(),image:boardImage,createdAt:old?.createdAt||Date.now()});$("#visionCardDialog").close();setVisionTab("board")}catch(e){$("#visionCardStatus").textContent=e.message}});
$("#visionDeleteCard").addEventListener("click",()=>{if(boardEditorId&&confirm("Delete this vision card on all synced devices?")){try{visionCommit(null,boardEditorId);$("#visionCardDialog").close()}catch(e){$("#visionCardStatus").textContent=e.message}}});
$("#taskGoalLink").addEventListener("change",()=>{const g=data.goals.find(g=>g.id===$("#taskGoalLink").value);$("#taskGoal").value=g?.title||"";const p=data.projects.find(p=>p.id===$("#taskProjectLink").value);if(p&&p.goalId!==g?.id){$("#taskProjectLink").value="";$("#taskProject").value=""}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)queueVisionSync()});
setInterval(()=>{if(!document.hidden)queueVisionSync()},180000);
// Migrate existing goals without overwriting remote records. Do not create tombstones from a blank device.
for(const [kind,items] of [["goal",data.goals],["board",data.visionBoard],["project",data.projects]])for(const old of items){const v=visionNormalize(old,kind);if(!visionRecords.has(v.id)){visionRecords.set(v.id,visionRecord(v));visionDirty.add(v.id)}}
visionProject();visionStatus(taskCloud.enabled?"Cloud sync on":"Stored on this device · connect task sync to sync goals");if(taskCloud.enabled)queueVisionSync(true);

// Goal workspaces and optional child projects; every board card points to an existing personal task.
let detailProjectId=null,workspaceTab="overview",workspaceEditorKind="goal",workspaceParentId="",workspaceAttachments=[],workspaceUploading=false,dependencyTaskId=null;
function projectGoal(p){return data.goals.find(g=>g.id===p?.goalId)||null}
function linkedProject(t){if(t.projectId)return data.projects.find(p=>p.id===t.projectId)||null;const matches=data.projects.filter(p=>p.title===t.project);return matches.length===1?matches[0]:null}
function projectTasks(p){return data.tasks.filter(t=>linkedProject(t)?.id===p.id)}
function workspaceTasks(w){return w.kind==="project"?projectTasks(w):goalTasks(w)}
function workspaceProgress(w){if(w.status==="completed")return 100;if(w.progressMode==="manual")return Math.max(0,Math.min(100,Number(w.manualProgress)||0));const extra=w.kind==="project"?[]:data.projects.filter(p=>p.goalId===w.id).flatMap(p=>p.milestones||[]);const all=[...workspaceTasks(w),...(w.milestones||[]),...extra];return all.length?Math.round(all.filter(t=>t.done).length/all.length*100):0}
function currentWorkspace(){return detailProjectId?data.projects.find(p=>p.id===detailProjectId):data.goals.find(g=>g.id===goalDetailId)}
const WORKSPACE_COLUMNS=[["backlog","Backlog"],["todo","To do"],["inprogress","In progress"],["done","Completed"]];
function taskBoardStatus(t){return t.done?"done":["backlog","todo","inprogress"].includes(t.projectStatus)?t.projectStatus:"todo"}
function blockedDependencies(t){return (t.dependencies||[]).filter(id=>!data.tasks.find(x=>x.id===id)?.done)}
function dependencyText(t){return blockedDependencies(t).map(id=>data.tasks.find(x=>x.id===id)?.title||"Missing task").join(", ")}
function changeBoardStatus(id,status){const t=data.tasks.find(x=>x.id===id);if(!t||!WORKSPACE_COLUMNS.some(x=>x[0]===status))return;if(status==="done"){completeRichTask(id,true);return}if(t.done)completeRichTask(id,false);t.projectStatus=status;save();render();refreshTaskLinkedCalendar()}
function dependencyCycle(id,ids){const visit=(x,seen)=>{if(x===id)return true;if(seen.has(x))return false;seen.add(x);return (data.tasks.find(t=>t.id===x)?.dependencies||[]).some(n=>visit(n,seen))};return ids.some(x=>visit(x,new Set()))}
function saveDependencies(id,ids){const t=data.tasks.find(t=>t.id===id);if(!t)throw Error("Task no longer exists.");const unique=[...new Set(ids)];if(unique.length>30||unique.some(x=>x===id||(!data.tasks.some(t=>t.id===x)&&!(t.dependencies||[]).includes(x))))throw Error("Invalid dependencies.");if(dependencyCycle(id,unique))throw Error("This creates a dependency cycle. Choose tasks that do not depend on this one.");t.dependencies=unique;save();render()}
function openDependencies(t){dependencyTaskId=t.id;const w=currentWorkspace(),tasks=w?workspaceTasks(w):data.tasks;const choices=[...new Map([...tasks.filter(x=>x.id!==t.id),...(t.dependencies||[]).map(id=>data.tasks.find(x=>x.id===id)||{id,title:"Missing or deleted task"})].map(x=>[x.id,x])).values()];$("#dependencyTitle").textContent=t.title;$("#dependencyChoices").innerHTML=choices.length?choices.map(x=>'<label class="dependency-choice"><input type="checkbox" data-dep-id="'+safe(x.id)+'" '+((t.dependencies||[]).includes(x.id)?"checked":"")+'><span>'+safe(x.title)+(x.done?" ✓":"")+'</span></label>').join(""):'<p class="fine-print">Add other tasks to this goal or project first.</p>';$("#dependencyStatus").textContent="";$("#goalDetailsDialog").close();$("#dependencyDialog").showModal()}
function reopenWorkspace(){if(currentWorkspace()){renderGoalDetails();$("#goalDetailsDialog").showModal()}}
function workspaceAttachmentHTML(w){return (w.attachments||[]).map(a=>{const url=validAttachmentUrl(a.fileUrl);return url?'<div class="detail-row"><a href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+safe(a.title||"Attachment")+'</a></div>':""}).join("")}
function renderWorkspaceAttachmentEditor(){$("#goalAttachmentList").innerHTML=workspaceAttachments.map((a,i)=>'<div class="detail-row"><a href="'+safe(validAttachmentUrl(a.fileUrl))+'" target="_blank" rel="noopener noreferrer">'+safe(a.title||"Attachment")+'</a><button type="button" class="text-button" data-remove-workspace-attachment="'+i+'">Remove</button></div>').join("");$("#goalUploadAttachments").disabled=workspaceUploading||workspaceAttachments.length>=10}
async function uploadWorkspaceFiles(){if(workspaceUploading||coverPhotoBusy)return;const files=Array.from($("#goalAttachmentInput").files||[]);if(!files.length){$("#goalAttachmentStatus").textContent="Choose files first.";return}if(files.length+workspaceAttachments.length>10||files.some(f=>f.size>5*1024*1024)){ $("#goalAttachmentStatus").textContent="Up to 10 files, each 5 MB or smaller.";return}workspaceUploading=true;$("#goalSaveBtn").disabled=true;renderWorkspaceAttachmentEditor();try{const token=await requestDriveToken();for(const file of files){$("#goalAttachmentStatus").textContent="Uploading "+file.name;workspaceAttachments.push(await uploadDriveFile(file,token));renderWorkspaceAttachmentEditor()}$("#goalAttachmentStatus").textContent="Uploaded privately. Save to attach files."}catch(e){$("#goalAttachmentStatus").textContent=e.message}finally{workspaceUploading=false;$("#goalSaveBtn").disabled=false;renderWorkspaceAttachmentEditor();$("#goalAttachmentInput").value=""}}
function workspaceTaskActions(t){return '<div class="kanban-card-actions"><button type="button" class="text-button" data-edit-task="'+safe(t.id)+'">Edit</button><button type="button" class="text-button" data-dependency-task="'+safe(t.id)+'">Dependencies'+((t.dependencies||[]).length?' ('+t.dependencies.length+')':'')+'</button><button type="button" class="text-button" data-schedule-workspace-task="'+safe(t.id)+'">Schedule</button></div>'}
function renderWorkspaceBoard(w){const tasks=workspaceTasks(w);return '<p class="fine-print">Move tasks using the status menu. Completed tasks sync back to Tasks and Calendar.</p><div class="kanban-scroll">'+WORKSPACE_COLUMNS.map(([status,label])=>{const list=tasks.filter(t=>taskBoardStatus(t)===status);return '<section class="kanban-column"><h3>'+label+' · '+list.length+'</h3>'+list.map(t=>'<article class="kanban-card"><strong>'+safe(t.title)+'</strong>'+(linkedProject(t)&&w.kind!=="project"?'<small>'+safe(linkedProject(t).title)+'</small>':"")+(taskDateTime(t)?'<small>'+safe(taskDateTime(t))+'</small>':"")+(!t.done&&blockedDependencies(t).length?'<span class="dependency-warning">Waiting on '+safe(dependencyText(t))+'</span>':"")+'<select aria-label="Move '+safe(t.title)+'" data-workspace-status="'+safe(t.id)+'">'+WORKSPACE_COLUMNS.map(([k,l])=>'<option value="'+k+'" '+(status===k?"selected":"")+'>'+l+'</option>').join("")+'</select>'+workspaceTaskActions(t)+'</article>').join("")+'</section>'}).join("")+'</div>'}
function workspaceTimelineItems(w){
 const items=[];const add=(date,title,kind,done=false)=>{if(date)items.push({date,title,kind,done})};add(w.startDate,w.title,"Start");add(w.targetDate,w.title,"Target",w.status==="completed");
 for(const m of w.milestones||[])add(m.date,m.title,"Milestone",m.done);
 if(w.kind!=="project")for(const p of data.projects.filter(p=>p.goalId===w.id)){add(p.startDate,p.title,"Project start");add(p.targetDate,p.title,"Project target",p.status==="completed");for(const m of p.milestones||[])add(m.date,m.title,p.title+" · milestone",m.done)}
 for(const t of workspaceTasks(w)){add(t.date+(t.date&&t.time?"T"+t.time:""),t.title,"Task deadline",t.done);for(const block of t.schedule||[])add(block.start,t.title,"Calendar block",t.done)}
 return items.sort((a,b)=>a.date.localeCompare(b.date));
}
function renderWorkspaceTimeline(w){const list=workspaceTimelineItems(w);return list.length?'<ol class="workspace-timeline">'+list.map(x=>'<li><small>'+safe(x.date.includes("T")?new Date(x.date).toLocaleString():x.date)+' · '+safe(x.kind)+'</small><strong>'+safe(x.title)+(x.done?" ✓":"")+'</strong></li>').join("")+'</ol>':'<p class="fine-print">Add task deadlines, milestone dates or calendar time blocks to see your timeline.</p>'}
function renderWorkspaceProjects(g){const projects=data.projects.filter(p=>p.goalId===g.id);return '<div class="project-list vision-masonry">'+(projects.length?projects.map(p=>visualWorkspaceCard(p,true)).join(""):'<p class="fine-print">No projects yet. Add a smaller project to organize this goal.</p>')+'</div>'}
function renderWorkspaceOverview(w){const p=workspaceProgress(w),m=w.milestones||[],tasks=workspaceTasks(w),images=w.kind==="project"?[]:data.visionBoard.filter(v=>v.goalId===w.id);
 return workspaceHero(w)+'<p class="fine-print">'+safe(w.category||"")+(w.kind==="project"?" · Project":" · "+safe(goalPeriod(w)))+' · '+safe(goalStatus(w))+'</p><progress class="goal-progress" max="100" value="'+p+'"></progress><p><strong>'+p+'%</strong> · '+(w.progressMode==="manual"?"Manual progress":"Tasks and milestones")+'</p>'+(w.targetDate?'<p>Target: '+safe(w.targetDate)+'</p>':"")+(w.why?'<h3>Why</h3><p>'+safe(w.why)+'</p>':"")+(w.next?'<h3>Next action</h3><p>'+safe(w.next)+'</p>':"")+(w.notes?'<h3>Notes</h3><p class="workspace-notes">'+safe(w.notes)+'</p>':"")+((w.attachments||[]).length?'<h3>Attachments</h3>'+workspaceAttachmentHTML(w):"")+'<h3>Milestones</h3>'+(m.length?m.map((m,i)=>'<label class="goal-milestone-row"><input type="checkbox" data-goal-detail-ms="'+i+'" '+(m.done?"checked":"")+'><span>'+safe(m.title)+(m.date?'<small>'+safe(m.date)+'</small>':"")+'</span></label>').join(""):'<p class="fine-print">No milestones yet.</p>')+'<h3>Linked tasks</h3>'+(tasks.length?tasks.map(t=>'<div class="goal-linked-task"><input type="checkbox" aria-label="Complete task" data-goal-task="'+safe(t.id)+'" '+(t.done?"checked":"")+'><span>'+safe(t.title)+(!t.done&&blockedDependencies(t).length?'<small class="dependency-warning"> · Waiting on '+safe(dependencyText(t))+'</small>':"")+'</span>'+workspaceTaskActions(t)+'</div>').join(""):'<p class="fine-print">Add a linked task to start making progress.</p>')+(images.length?'<h3>Vision images</h3>'+images.map(v=>'<button class="secondary" type="button" data-board-id="'+safe(v.id)+'">'+(validVisionImage(v.image)?'<img class="vision-goal-img" src="'+v.image+'" alt="">':"")+' '+safe(v.title)+'</button>').join(""):"");
}
function projectEditorOptions(task,prefill){const p=linkedProject(task||{})||data.projects.find(p=>p.id===prefill.projectId);$("#taskProjectLink").innerHTML='<option value="">None</option>'+data.projects.map(x=>'<option value="'+safe(x.id)+'">'+safe(projectGoal(x)?.title||"Unlinked goal")+' / '+safe(x.title)+'</option>').join("");$("#taskProjectLink").value=p?.id||"";if(p){$("#taskProject").value=p.title;const g=projectGoal(p);if(g){$("#taskGoalLink").value=g.id;$("#taskGoal").value=g.title}}}
$("#taskProjectLink").addEventListener("change",()=>{const p=data.projects.find(p=>p.id===$("#taskProjectLink").value);$("#taskProject").value=p?.title||"";const g=projectGoal(p);if(g){$("#taskGoalLink").value=g.id;$("#taskGoal").value=g.title}});
$("#goalAttachmentList").addEventListener("click",e=>{const b=e.target.closest("[data-remove-workspace-attachment]");if(b&&!workspaceUploading){workspaceAttachments.splice(Number(b.dataset.removeWorkspaceAttachment),1);renderWorkspaceAttachmentEditor()}});
$("#goalUploadAttachments").addEventListener("click",uploadWorkspaceFiles);
$("#goalDialog").addEventListener("cancel",e=>{if(workspaceUploading||coverPhotoBusy)e.preventDefault()});
$("#workspaceTabs").addEventListener("click",e=>{const b=e.target.closest("[data-workspace-tab]");if(b){workspaceTab=b.dataset.workspaceTab;renderGoalDetails()}});
$("#workspaceBreadcrumb").addEventListener("click",e=>{if(e.target.closest("[data-back-goal]")){detailProjectId=null;workspaceTab="projects";renderGoalDetails()}});
$("#goalCreateProjectBtn").addEventListener("click",()=>{const g=data.goals.find(g=>g.id===goalDetailId);if(!g)return;$("#goalDetailsDialog").close();openGoalEditor(null,g)});
$("#closeDependency").addEventListener("click",()=>{$("#dependencyDialog").close();reopenWorkspace()});
$("#dependencyForm").addEventListener("submit",e=>{e.preventDefault();try{const ids=$$("#dependencyChoices [data-dep-id]:checked").map(el=>el.dataset.depId);saveDependencies(dependencyTaskId,ids);$("#dependencyDialog").close();reopenWorkspace()}catch(e){$("#dependencyStatus").textContent=e.message}});

// Photo covers use only the user's locally selected photos or their existing private board photos.
let workspaceCoverMode="auto",workspaceCoverUpload="",coverPhotoBusy=false;
function visionPhotoCount(){return [...data.visionBoard,...data.goals,...data.projects].reduce((n,v)=>n+Number(!!validVisionImage(v.image))+Number(!!validVisionImage(v.coverImage)),0)}
function workspaceCover(w){
 if(!w||w.coverMode==="none")return "";
 if(w.coverMode==="uploaded")return validVisionImage(w.coverImage);
 if(w.coverMode==="board")return validVisionImage(data.visionBoard.find(v=>v.id===w.coverBoardId)?.image);
 if(w.kind!=="project")return validVisionImage(data.visionBoard.find(v=>v.goalId===w.id&&validVisionImage(v.image))?.image);
 return "";
}
function coverHTML(w,withStatus=true){const img=workspaceCover(w),status=goalStatus(w);if(w.coverMode==="none")return status==="active"?"":'<div class="vision-text-status">'+safe(status==="completed"?"Completed":"Paused")+'</div>';return '<div class="vision-cover">'+(img?'<img src="'+img+'" alt="" loading="lazy">':'<div class="vision-cover-empty"><span aria-hidden="true">▧</span><span>Add your own photo</span></div>')+(withStatus&&status!=="active"?'<span class="vision-card-status '+safe(status)+'">'+safe(status==="completed"?"Completed":"Paused")+'</span>':"")+'</div>'}
function visualWorkspaceCard(w,isProject=false){const p=workspaceProgress(w),tasks=workspaceTasks(w),meta=isProject?tasks.length+" tasks":data.projects.filter(x=>x.goalId===w.id).length+" projects";
 return '<button type="button" class="'+(isProject?"project-card":"goal-card goal-interactive")+'" '+(isProject?"data-open-workspace-project":"data-goal-id")+'="'+safe(w.id)+'">'+coverHTML(w)+'<div class="vision-card-copy"><span class="vision-card-category">'+safe(isProject?"Project":w.category)+'</span><h3>'+safe(w.title)+'</h3>'+(w.next||w.why?'<p>'+safe((w.next||w.why).slice(0,95))+'</p>':"")+'<div class="vision-card-meta"><span>'+safe(meta)+'</span><strong>'+p+'%</strong></div><progress class="goal-progress" max="100" value="'+p+'" aria-label="Progress"></progress>'+(w.targetDate?'<span class="vision-card-date">Target '+safe(dateLabel(w.targetDate))+'</span>':"")+'</div></button>'
}
function workspaceHero(w){const img=workspaceCover(w);return '<div class="workspace-hero">'+(img?'<img src="'+img+'" alt="Your chosen cover photo">':'<div class="vision-cover-empty"><span aria-hidden="true">▧</span><span>Make this goal visual</span></div>')+'<button type="button" class="workspace-cover-action" data-edit-workspace-cover>'+(img?"Change cover":"Add cover photo")+'</button></div>'}
function coverSourceOptions(w){
 const choices=data.visionBoard.filter(v=>validVisionImage(v.image));
 const autoLabel=w?.kind==="project"||workspaceEditorKind==="project"?"No automatic photo":"Use first linked vision photo";
 $("#workspaceCoverSource").innerHTML='<option value="auto">'+autoLabel+'</option><option value="none">No cover</option>'+(workspaceCoverUpload?'<option value="uploaded">My uploaded cover</option>':"")+choices.map(v=>'<option value="board:'+safe(v.id)+'">'+safe(v.title)+'</option>').join("");
 if(!["auto","none","uploaded"].includes(workspaceCoverMode)&&!choices.some(v=>"board:"+v.id===workspaceCoverMode))workspaceCoverMode="none";
 $("#workspaceCoverSource").value=workspaceCoverMode;
}
function updateCoverPreview(){
 const w={id:goalEditorId,kind:workspaceEditorKind,coverMode:workspaceCoverMode.startsWith("board:")?"board":workspaceCoverMode,coverBoardId:workspaceCoverMode.startsWith("board:")?workspaceCoverMode.slice(6):"",coverImage:workspaceCoverUpload};
 const img=workspaceCover(w);$("#workspaceCoverPreview").innerHTML=img?'<img src="'+img+'" alt="Cover preview">':'<p class="fine-print">No photo selected yet.</p>';
}
function initCoverEditor(w){
 workspaceCoverUpload=validVisionImage(w?.coverImage);workspaceCoverMode=w?.coverMode==="board"?"board:"+w.coverBoardId:w?.coverMode||"auto";
 if(workspaceCoverMode==="uploaded"&&!workspaceCoverUpload)workspaceCoverMode="none";
 $("#workspaceCoverInput").value="";$("#workspaceCoverStatus").textContent="";coverSourceOptions(w);updateCoverPreview();
}
function workspaceCoverFields(){return {coverMode:workspaceCoverMode.startsWith("board:")?"board":workspaceCoverMode,coverBoardId:workspaceCoverMode.startsWith("board:")?workspaceCoverMode.slice(6):"",coverImage:workspaceCoverMode==="uploaded"?workspaceCoverUpload:""}}
$("#workspaceCoverSource").addEventListener("change",()=>{workspaceCoverMode=$("#workspaceCoverSource").value;updateCoverPreview()});
$("#workspaceCoverInput").addEventListener("change",async()=>{const f=$("#workspaceCoverInput").files?.[0];if(!f||coverPhotoBusy||workspaceUploading)return;const old=[...data.goals,...data.projects].find(v=>v.id===goalEditorId);if(!validVisionImage(old?.coverImage)&&visionPhotoCount()>=30){$("#workspaceCoverStatus").textContent="30 private photos are currently supported. Choose an existing Vision Board image or remove a photo.";return}coverPhotoBusy=true;$("#goalSaveBtn").disabled=true;$("#goalUploadAttachments").disabled=true;$("#workspaceCoverStatus").textContent="Preparing your photo…";try{workspaceCoverUpload=await compressVisionPhoto(f);workspaceCoverMode="uploaded";coverSourceOptions(old);updateCoverPreview();$("#workspaceCoverStatus").textContent="Photo ready. Save to sync."}catch(e){$("#workspaceCoverStatus").textContent=e.message}finally{coverPhotoBusy=false;$("#goalSaveBtn").disabled=workspaceUploading;renderWorkspaceAttachmentEditor();$("#workspaceCoverInput").value=""}});
$("#goalDetailsBody").addEventListener("click",e=>{if(e.target.closest("[data-edit-workspace-cover]")){const w=currentWorkspace();if(w){$("#goalDetailsDialog").close();openGoalEditor(w);$("#workspaceCoverEditor").scrollIntoView?.({block:"start",behavior:"smooth"})}}});

// Initial migration preserves existing tasks and also recovers locally saved records after an interrupted merge.
if(taskRecords.size){for(const t of data.tasks)if(!taskRecords.has(t.id)){taskRecords.set(t.id,makeTaskRecord(t.id,t));taskDirty.add(t.id)}projectSyncedTasks()}
else reconcileTasks({allowDeletes:false});
updateTaskSyncButtons();if(taskCloud.enabled)queueTaskCloudSync(true);

// Personal assistant. Model output is untrusted; only whitelisted, validated proposals reach app tools.
const AI_PREF_KEY="myLifeHQ.assistantPrefs.v1";
let aiPrefs={mode:"assisted",tasks:true,calendar:true,goals:true,notes:false,memory:true};
try{aiPrefs={...aiPrefs,...JSON.parse(localStorage.getItem(AI_PREF_KEY)||"{}")}}catch{}
const aiHistory=[],aiEventRefs=new Map();let aiMemory=[],aiPending=[],aiBusy=false;
const aiShares={tasks:"#aiShareTasks",calendar:"#aiShareCalendar",goals:"#aiShareGoals",notes:"#aiShareNotes",memory:"#aiShareMemory"};
function aiConfig(){return taskCloud.enabled?taskCloud:pushPrefs}
function aiApi(path,body={}){return pushApi("/ai/"+path,body,aiConfig())}
let aiUsageInfo=null;
function aiUpdateUsage(u){
 if(!u||!Number.isFinite(u.used)||!Number.isFinite(u.limit)||!Number.isFinite(u.resetAt))return;
 if(aiUsageInfo&&(u.day<aiUsageInfo.day||u.day===aiUsageInfo.day&&u.used<aiUsageInfo.used))return;
 aiUsageInfo=u;
 $("#aiUsageCount").textContent=u.used+" / "+u.limit+" used · "+u.remaining+" remaining";
 $("#aiUsageProgress").max=u.limit;$("#aiUsageProgress").value=Math.min(u.used,u.limit);
 $("#aiUsageReset").textContent="Resets "+new Date(u.resetAt).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"})+" · shared across devices. Cloudflare may limit usage sooner.";
 $("#aiUsageProgress").parentElement?.setAttribute("data-low",String(u.remaining<=5));
 $("#aiSend").disabled=aiBusy||u.remaining===0;
}
async function aiRefreshUsage(){
 try{aiUpdateUsage(await aiApi("usage"))}catch(e){$("#aiUsageCount").textContent="Cannot verify usage. Tap Refresh to try again."}
}
$("#aiRefreshUsage").addEventListener("click",aiRefreshUsage);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&$("#aiDialog").open)aiRefreshUsage()});
setInterval(()=>{if(!document.hidden&&$("#aiDialog").open)aiRefreshUsage()},60000);
function aiStatus(s){$("#aiStatus").textContent=s}
function aiMemoryRender(){
 $("#aiMemoryList").innerHTML=aiMemory.length?aiMemory.map(m=>'<div class="ai-memory-item"><span>'+safe(m.text)+'</span><button type="button" class="text-button" data-remove-ai-memory="'+safe(m.id)+'">Remove</button></div>').join(""):'<p class="fine-print">No memories saved yet.</p>';
}
async function aiConnect(){
 try{const r=await aiApi("status");aiMemory=r.memory;aiMemoryRender();aiUpdateUsage(r.usage);aiStatus(r.configured?"Connected · Free daily limit: "+r.limit:"Add a Workers AI binding named AI in Cloudflare.")}
 catch(e){aiStatus("Not connected: "+e.message+" Connect Task sync or Notification settings first.")}
}
function aiSavePrefs(){aiPrefs.mode=$("#aiMode").value;for(const [key,sel] of Object.entries(aiShares))aiPrefs[key]=$(sel).checked;localStorage.setItem(AI_PREF_KEY,JSON.stringify(aiPrefs))}
function aiOpen(){
 $("#aiMode").value=aiPrefs.mode;for(const [key,sel] of Object.entries(aiShares))$(sel).checked=!!aiPrefs[key];
 const today=dateKey(new Date()),open=data.tasks.filter(t=>!t.done);
 $("#aiInsights").textContent=open.filter(t=>t.date&&t.date<today).length+" overdue · "+open.filter(t=>t.date===today).length+" due today · "+data.goals.length+" goals. Ask for a plan or a review.";
 $("#aiDialog").showModal();aiConnect();
}
function aiMessage(role,message){aiHistory.push({role,content:message});const div=document.createElement("div");div.className="ai-msg "+role;div.textContent=message;$("#aiChat").appendChild(div);$("#aiChat").scrollTop=$("#aiChat").scrollHeight}
const aiStr=(x,n=160)=>typeof x==="string"?x.trim().slice(0,n):"";
function aiDate(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T12:00:00");return Number.isFinite(+d)&&dateKey(d)===v}
function aiTime(v){return typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)}
async function aiContext(){
 const now=new Date(),c={today:dateKey(now),time:localTime(now),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 if(aiPrefs.tasks){const tasks=data.tasks.slice().sort((a,b)=>Number(a.done)-Number(b.done)||taskSort(a,b));c.tasks=tasks.slice(0,45).map(t=>({id:t.id,title:aiStr(t.title,120),date:t.date,time:t.time,done:t.done,urgency:t.urgency,goal:aiStr(linkedGoal(t)?.title||t.goal,80),goalId:linkedGoal(t)?.id,project:aiStr(linkedProject(t)?.title||t.project,80),projectId:linkedProject(t)?.id,boardStatus:taskBoardStatus(t),dependencies:(t.dependencies||[]).slice(0,10),waitingOn:blockedDependencies(t).length,tags:(t.tags||[]).slice(0,5),subtasks:(t.subtasks||[]).slice(0,5).map(s=>({title:aiStr(s.title,80),done:s.done}))}));c.taskCount=tasks.length}
 if(aiPrefs.goals){c.goals=data.goals.slice(0,20).map(g=>({title:aiStr(g.title,70),category:g.category,next:aiStr(g.next,100),why:aiStr(g.why,140),id:g.id,period:g.period,targetDate:g.targetDate,status:goalStatus(g),progress:goalProgress(g),milestones:(g.milestones||[]).slice(0,8).map(m=>({title:aiStr(m.title,80),date:m.date,done:m.done}))}));c.goalCount=data.goals.length;c.projects=data.projects.slice(0,20).map(p=>({id:p.id,title:aiStr(p.title,100),goalId:p.goalId,targetDate:p.targetDate,status:goalStatus(p),progress:workspaceProgress(p),milestones:(p.milestones||[]).slice(0,6).map(m=>({title:aiStr(m.title,80),date:m.date,done:m.done})),...(aiPrefs.notes?{notes:aiStr(p.notes,200)}:{})}));c.projectCount=data.projects.length;c.visionBoard=data.visionBoard.slice(0,20).map(v=>({title:aiStr(v.title,100),category:v.category,caption:aiStr(v.caption,160),goalId:v.goalId}));c.visionCount=data.visionBoard.length}
 if(aiPrefs.notes)c.notes=aiStr(data.notes,1800);
 aiEventRefs.clear();
 if(aiPrefs.calendar){try{const ev=(await loadPushCalendarEvents()).sort((a,b)=>eventStart(a)-eventStart(b));const max=55;c.calendar={rangeStart:dateKey(shiftDate(now,-1)),rangeEnd:dateKey(shiftDate(now,43)),total:ev.length,complete:ev.length<=max,events:ev.slice(0,max).map((e,i)=>{const id="event-"+crypto.randomUUID().slice(0,12);aiEventRefs.set(id,e);return {id,title:aiStr(e.summary,100),start:e.start?.dateTime||e.start?.date,end:e.end?.dateTime||e.end?.date,busy:e.transparency!=="transparent",calendar:calendars.find(x=>x.id===eventCalendarId(e))?.name,checklist:eventChecklistEntries(e).slice(0,4).map(t=>({title:aiStr(t.title,75),done:t.done}))}})}}catch(e){c.calendar={available:false,message:googleErrorText(e)}}}
 // Keep payload bounded; do not silently imply a truncated schedule is complete.
 while(JSON.stringify(c).length>17000){if(c.calendar?.events?.length){const removed=c.calendar.events.pop();aiEventRefs.delete(removed.id);c.calendar.complete=false}else if(c.tasks?.length)c.tasks.pop();else if(c.goals?.length)c.goals.pop();else if(c.visionBoard?.length)c.visionBoard.pop();else if(c.projects?.length)c.projects.pop();else break}
 return c;
}
const AI_TYPES=["create_task","edit_task","complete_task","schedule_task","create_event","edit_event","create_goal","edit_goal","add_milestone","create_vision_card","create_project","edit_project","append_note","remember"];
function aiValidate(a){
 if(!a||!AI_TYPES.includes(a.type))return null;
 const p={type:a.type};
 for(const [key,max] of Object.entries({id:160,title:120,notes:1500,text:500,category:60,why:500,next:100,location:180,description:1500,goalId:160,projectId:160,caption:650}))if(typeof a[key]==="string")p[key]=aiStr(a[key],max);
 for(const k of ["date","time","start","end"]){if(a[k]!==undefined){if(a[k]===""&&["date","time"].includes(k)){p[k]="";continue}if(!(k==="date"?aiDate(a[k]):aiTime(a[k])))return null;p[k]=a[k]}}
 if(["yearly","quarterly","monthly","longterm","unspecified"].includes(a.period))p.period=a.period;if(["active","paused","completed"].includes(a.status))p.status=a.status;if(p.goalId&&(!aiPrefs.goals||!data.goals.some(g=>g.id===p.goalId)))return null;if(p.projectId&&(!aiPrefs.goals||!data.projects.some(g=>g.id===p.projectId)))return null;if(a.type==="create_project"&&(!aiPrefs.goals||!p.goalId))return null;if(a.type==="edit_goal"&&(!aiPrefs.goals||!data.goals.some(g=>g.id===p.id)))return null;if(a.type==="edit_project"&&(!aiPrefs.goals||!data.projects.some(g=>g.id===p.id)))return null;if(a.type==="add_milestone"&&(!aiPrefs.goals||![...data.goals,...data.projects].some(g=>g.id===p.id)))return null;
 if([1,2,3].includes(a.urgency))p.urgency=a.urgency;
 if(Array.isArray(a.tags))p.tags=a.tags.map(x=>aiStr(x,40)).filter(Boolean).slice(0,8);
 if(Array.isArray(a.subtasks))p.subtasks=a.subtasks.map(x=>aiStr(x,120)).filter(Boolean).slice(0,10);
 if(a.type==="complete_task"){if(typeof a.done!=="boolean")return null;p.done=a.done}
 if(["edit_task","complete_task","schedule_task"].includes(a.type)&&(!aiPrefs.tasks||!data.tasks.some(t=>t.id===p.id)))return null;
 if(a.type==="edit_event"&&(!aiPrefs.calendar||!aiEventRefs.has(p.id)))return null;
 if(["create_task","create_event","create_goal","create_vision_card","create_project","add_milestone"].includes(a.type)&&!p.title)return null;
 if(["remember","append_note"].includes(a.type)&&!p.text)return null;
 if(["schedule_task","create_event"].includes(a.type)&&(!p.date||!p.start||!p.end||p.end<=p.start))return null;
 if(a.type==="edit_event"&&((a.date!==undefined&&!p.date)||(p.start&&!p.end)||(!p.start&&p.end)||p.start&&p.end<=p.start))return null;
 if(a.type==="create_task"&&p.time&&!p.date)return null;
 return p;
}
function aiActionLabel(a){
 const t=data.tasks.find(t=>t.id===a.id),e=aiEventRefs.get(a.id),g=[...data.goals,...data.projects].find(g=>g.id===a.id);
 const labels={create_task:"Create task",edit_task:"Review task edit",complete_task:a.done?"Complete task":"Reopen task",schedule_task:"Review task calendar block",create_event:"Review new calendar event",edit_event:"Review event edit",create_goal:"Create goal",create_project:"Create project",edit_project:"Update project",edit_goal:"Update goal",add_milestone:"Add milestone to "+(g?.title||"goal"),create_vision_card:"Create vision card",append_note:"Append to notes",remember:"Save memory"};
 return labels[a.type]+": "+(a.title||t?.title||e?.summary||g?.title||a.text||"");
}
function aiRenderActions(){
 $("#aiActions").innerHTML=aiPending.map((a,i)=>{const fields=Object.entries(a).filter(([k])=>!["type","id","title"].includes(k)).map(([k,v])=>k+": "+(Array.isArray(v)?v.join(", "):v)).join("\n");return '<div class="ai-action"><strong>'+safe(aiActionLabel(a))+'</strong><pre>'+safe(fields)+'</pre><div class="ai-compose-row"><button type="button" class="primary" data-ai-approve="'+i+'">'+(["create_event","edit_event","schedule_task","edit_task"].includes(a.type)?"Open editor":"Approve")+'</button><button type="button" class="secondary" data-ai-reject="'+i+'">Dismiss</button></div></div>'}).join("");
}
async function aiRemember(text){const r=await aiApi("memory/add",{text});aiMemory=r.memory;aiMemoryRender()}
async function aiApply(a){
 const t=data.tasks.find(t=>t.id===a.id);
 if(["edit_task","complete_task","schedule_task"].includes(a.type)&&!t)throw Error("Task no longer exists.");
 switch(a.type){
 case "remember":await aiRemember(a.text);return "Memory saved.";
 case "append_note":data.notes=(data.notes||"")+(data.notes?"\n\n":"")+a.text;$("#notesArea").value=data.notes;save();return "Note appended on this device.";
 case "create_goal":{const cats=["Career","Money","Education","Health & wellness","Travel","Lifestyle","Personal development","Relationships","Home","Experiences & hobbies"];visionCommit({id:crypto.randomUUID(),kind:"goal",title:a.title.slice(0,70),category:cats.includes(a.category)?a.category:"Personal development",why:a.why||"",next:a.next||"",targetDate:a.date||"",status:"active",progressMode:"auto",period:a.period||"unspecified",milestones:[],createdAt:Date.now()});return "Goal created. It will sync when connected."}
 case "edit_goal":{const g=data.goals.find(g=>g.id===a.id);if(!g)throw Error("Goal no longer exists.");const patch={...g};if(a.title)patch.title=a.title.slice(0,100);if(a.date!==undefined)patch.targetDate=a.date;if(patch.startDate&&patch.targetDate&&patch.targetDate<patch.startDate)throw Error("Target date precedes goal start.");if(a.next!==undefined)patch.next=a.next;if(a.status)patch.status=a.status;if(a.period)patch.period=a.period;if(a.title&&a.title!==g.title){for(const t of data.tasks)if(linkedGoal(t)?.id===g.id){t.goalId=g.id;t.goal=patch.title}save()}visionCommit(patch);return "Goal updated."}
 case "add_milestone":{const g=[...data.goals,...data.projects].find(g=>g.id===a.id);if(!g)throw Error("Goal no longer exists.");if((g.milestones||[]).length>=30)throw Error("Milestone limit reached.");visionCommit({...g,milestones:[...(g.milestones||[]),{id:crypto.randomUUID(),title:a.title,date:a.date||"",done:false}]});return "Milestone added."}
 case "create_vision_card":visionCommit({id:crypto.randomUUID(),kind:"board",title:a.title.slice(0,100),category:GOAL_CATEGORIES.includes(a.category)?a.category:"Personal development",caption:a.caption||"",goalId:a.goalId||"",image:"",createdAt:Date.now()});return "Vision card created. You can add a photo in Vision.";
 case "create_project":{const g=data.goals.find(g=>g.id===a.goalId);if(!g)throw Error("Parent goal no longer exists.");visionCommit({id:crypto.randomUUID(),kind:"project",title:a.title.slice(0,100),category:g.category,goalId:g.id,targetDate:a.date||"",status:"active",progressMode:"auto",milestones:[],notes:a.notes||"",attachments:[],createdAt:Date.now()});return "Project created within the goal."}
 case "edit_project":{const p=data.projects.find(p=>p.id===a.id);if(!p)throw Error("Project no longer exists.");const updated={...p};if(a.title)updated.title=a.title.slice(0,100);if(a.date!==undefined)updated.targetDate=a.date;if(updated.startDate&&updated.targetDate&&updated.targetDate<updated.startDate)throw Error("Target date precedes start date.");if(a.status)updated.status=a.status;if(a.notes!==undefined)updated.notes=a.notes;if(updated.title!==p.title){for(const t of projectTasks(p)){t.projectId=p.id;t.project=updated.title}save()}visionCommit(updated);return "Project updated."}
 case "create_task":{const p=data.projects.find(p=>p.id===a.projectId),g=projectGoal(p)||data.goals.find(g=>g.id===a.goalId);data.tasks.unshift({id:crypto.randomUUID(),title:a.title,projectId:p?.id||"",project:p?.title||"",goalId:g?.id||"",goal:g?.title||"",date:a.date||"",time:a.time||"",done:false,createdAt:Date.now(),urgency:a.urgency||0,tags:a.tags||[],notes:a.notes||"",subtasks:(a.subtasks||[]).map(title=>({title,done:false})),repeat:"none",repeatEvery:1,reminderMode:"default",photos:[]});save();render();return "Task created.";}
 case "complete_task":if(completeRichTask(a.id,a.done)===false)return "Completion cancelled.";return a.done?"Task completed.":"Task reopened.";
 case "edit_task":$("#aiDialog").close();openTaskEditor(t);for(const [k,sel] of Object.entries({title:"#taskEditTitle",date:"#taskEditDate",time:"#taskEditTime",urgency:"#taskUrgency",notes:"#taskNotes"}))if(a[k]!==undefined)$(sel).value=String(a[k]);updateTaskEditorFields();return "Task editor opened. Save to apply changes.";
 case "schedule_task":if(!accessToken)throw Error("Connect Calendar first.");$("#aiDialog").close();scheduleTaskOnCalendar(t);break;
 case "create_event":if(!accessToken)throw Error("Connect Calendar first.");$("#aiDialog").close();openEventDialog(new Date(a.date+"T12:00:00"));$("#eventTitle").value=a.title;$("#eventLocation").value=a.location||"";$("#eventDescription").value=a.description||"";break;
 case "edit_event":{const ref=aiEventRefs.get(a.id);if(!ref||!accessToken)throw Error("Refresh calendar and ask again.");const fresh=(await calendarClient().events.get({calendarId:eventCalendarId(ref),eventId:ref.id})).result;if(!fresh?.id||fresh.status==="cancelled"||!canEdit({...fresh,_calendarId:eventCalendarId(ref)}))throw Error("Event is no longer editable.");$("#aiDialog").close();openEventDialog(new Date(eventDate(fresh)+"T12:00:00"),{...fresh,_calendarId:eventCalendarId(ref)});if(a.title)$("#eventTitle").value=a.title;break}
 }
 if(a.date){const oldStart=$("#eventDate").value,oldEnd=$("#eventEndDate").value;const span=a.type==="edit_event"&&!a.start&&aiDate(oldStart)&&aiDate(oldEnd)?Math.max(0,Math.round((Date.parse(oldEnd)-Date.parse(oldStart))/86400000)):0;$("#eventDate").value=a.date;$("#eventEndDate").value=dateKey(shiftDate(new Date(a.date+"T12:00:00"),span));lastFormStart=a.date}
 if(a.start&&a.end){$("#eventAllDay").checked=false;$("#eventStart").value=a.start;$("#eventEnd").value=a.end;syncTimeFields()}
 updateTravelPreview();return "Calendar editor opened. Review the conflict check and save to apply.";
}
async function aiSend(){
 if(aiBusy)return;if(aiUsageInfo?.remaining===0){await aiRefreshUsage();if(aiUsageInfo?.remaining===0){aiStatus("Daily limit reached. Wait until the reset time.");return}}const msg=$("#aiInput").value.trim();if(!msg)return;
 if(aiPending.length&&!confirm("Dismiss previous unapplied suggestions and ask a new question?"))return;
 aiPending=[];aiRenderActions();aiSavePrefs();aiBusy=true;$("#aiSend").disabled=true;$("#aiMode").disabled=true;for(const sel of Object.values(aiShares))$(sel).disabled=true;$("#aiInput").value="";
 const history=aiHistory.slice(-8).map(m=>({role:m.role,content:m.content.slice(0,1800)}));aiMessage("user",msg);aiStatus("Reading selected app sections…");
 try{const context=await aiContext();aiStatus("Thinking…");const result=await aiApi("chat",{message:msg,context,history,useMemory:aiPrefs.memory});aiUpdateUsage(result.usage);aiMessage("assistant",result.reply);const proposals=(result.actions||[]).map(aiValidate).filter(Boolean);
 if(aiPrefs.mode==="advisory"){if(proposals.length)aiStatus("Advisory mode: no changes applied.");else aiStatus("Ready.")}
 else {aiPending=proposals; if(aiPrefs.mode==="automatic"&&/^auto:\s/i.test(msg)){const rest=[];for(const a of proposals){if(["create_task","remember"].includes(a.type)){try{aiMessage("assistant",await aiApply(a))}catch(e){rest.push(a)}}else rest.push(a)}aiPending=rest}aiRenderActions();aiStatus(aiPending.length?"Review the proposed changes below.":"Ready.")}
 }catch(e){aiStatus("Could not answer: "+e.message);$("#aiInput").value=msg;await aiRefreshUsage()}
 finally{aiBusy=false;$("#aiSend").disabled=aiUsageInfo?.remaining===0;$("#aiMode").disabled=false;for(const sel of Object.values(aiShares))$(sel).disabled=false}
}
$("#openAi").addEventListener("click",aiOpen);$("#closeAi").addEventListener("click",()=>$("#aiDialog").close());
$("#aiConnect").addEventListener("click",aiConnect);$("#aiMode").addEventListener("change",aiSavePrefs);for(const sel of Object.values(aiShares))$(sel).addEventListener("change",()=>{aiSavePrefs();aiHistory.length=0;aiPending=[];$("#aiChat").innerHTML="";aiRenderActions();aiStatus("Sharing preferences updated; prior conversation cleared.")});
$("#aiForm").addEventListener("submit",e=>{e.preventDefault();aiSend()});
$("#aiClearChat").addEventListener("click",()=>{if(aiBusy)return;aiHistory.length=0;aiPending=[];$("#aiChat").innerHTML="";aiRenderActions();aiStatus("Conversation cleared. Saved memories are unchanged.")});
document.addEventListener("click",e=>{const b=e.target.closest("[data-ai-prompt]");if(b&&!aiBusy)$("#aiInput").value=b.dataset.aiPrompt});
$("#aiMemoryForm").addEventListener("submit",async e=>{e.preventDefault();try{await aiRemember($("#aiMemoryInput").value.trim());$("#aiMemoryInput").value="";aiStatus("Memory saved.")}catch(err){aiStatus(err.message)}});
$("#aiMemoryList").addEventListener("click",async e=>{const b=e.target.closest("[data-remove-ai-memory]");if(!b||!confirm("Forget this memory on all devices?"))return;try{const r=await aiApi("memory/delete",{id:b.dataset.removeAiMemory});aiMemory=r.memory;aiMemoryRender();aiStatus("Memory removed.")}catch(err){aiStatus(err.message)}});
$("#aiActions").addEventListener("click",async e=>{if(aiBusy)return;const b=e.target.closest("[data-ai-approve],[data-ai-reject]");if(!b)return;const i=Number(b.dataset.aiApprove??b.dataset.aiReject),a=aiPending[i];if(!a)return;if(b.dataset.aiReject!==undefined){aiPending.splice(i,1);aiRenderActions();return}if(aiPrefs.mode==="advisory"){aiStatus("Switch to Assisted mode to approve this proposal.");return}aiBusy=true;b.disabled=true;try{const msg=await aiApply(a);aiPending.splice(i,1);aiRenderActions();aiStatus(msg);aiMessage("assistant",msg)}catch(err){aiStatus(err.message);b.disabled=false}finally{aiBusy=false}});
$("#aiVoice").addEventListener("click",()=>{const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){aiStatus("Voice recognition is unavailable here. Use the microphone on your iPhone keyboard to dictate.");$("#aiInput").focus();return}try{const r=new Speech();r.lang=navigator.language||"en-US";r.interimResults=false;r.onresult=e=>{$("#aiInput").value+=($("#aiInput").value?" ":"")+e.results[0][0].transcript};r.onerror=()=>aiStatus("Voice was unavailable. Try your keyboard microphone instead.");r.start();aiStatus("Listening…")}catch{aiStatus("Use your keyboard microphone to dictate.")}});

if('serviceWorker'in navigator&&location.protocol!=='file:'){navigator.serviceWorker.register('./sw.js').catch(()=>{})}
render();const lastView=localStorage.getItem(VIEW_KEY);showView(["today","vision","tasks","calendar","notes"].includes(lastView)?lastView:"today",false);restoreCalendarSession();
