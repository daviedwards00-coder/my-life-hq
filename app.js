const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const KEY="myLifeHQ.v1";
let data=JSON.parse(localStorage.getItem(KEY)||'{"tasks":[],"goals":[],"notes":""}');
let filter="open", category="All";
const save=()=>localStorage.setItem(KEY,JSON.stringify(data));
const safe=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=d=>d?new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"}):"";
function renderTasks(target,items){const el=$(target);if(!items.length){el.className="task-list empty-state";el.textContent="Nothing here yet. Add a task when it comes to mind.";return}
el.className="task-list";el.innerHTML=items.map(t=>`<div class="task-row"><input type="checkbox" data-check="${t.id}" ${t.done?"checked":""}><span class="task-text ${t.done?"done":""}">${safe(t.title)}</span><span class="task-date">${dateLabel(t.date)}</span><button class="delete-task" data-delete="${t.id}" aria-label="Delete task">×</button></div>`).join("");}
function render(){const open=data.tasks.filter(t=>!t.done);$("#openCount").textContent=open.length;$("#goalCount").textContent=data.goals.length;
const today=new Date().toISOString().slice(0,10);$("#todayDate").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
renderTasks("#todayTasks",open.filter(t=>!t.date||t.date<=today).slice(0,3));
let items=filter==="open"?open:filter==="done"?data.tasks.filter(t=>t.done):data.tasks;renderTasks("#allTasks",items);
const cats=["All","Career","Money","Education","Health & wellness","Travel","Lifestyle","Personal development","Relationships","Home","Experiences & hobbies"];
$("#categoryPills").innerHTML=cats.map(c=>`<button class="pill ${category===c?"active":""}" data-category="${safe(c)}">${safe(c)}</button>`).join("");
const goals=data.goals.filter(g=>category==="All"||g.category===category);
$("#goalGrid").className=goals.length?"goal-grid":"goal-grid empty-state";$("#goalGrid").innerHTML=goals.length?goals.map(g=>`<article class="goal-card"><div class="goal-art">✧</div><h3>${safe(g.title)}</h3><p>${safe(g.why||"A goal worth making space for.")}</p><small>${safe(g.category)}${g.next?" · Next: "+safe(g.next):""}</small></article>`).join(""):"No goals in this category yet.";
}
function showView(name){$$(".view").forEach(v=>v.classList.toggle("active",v.id===name+"View"));$$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));window.scrollTo(0,0)}
$$(".nav-item").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.go)));
$("#taskForm").addEventListener("submit",e=>{e.preventDefault();const title=$("#taskInput").value.trim();if(!title)return;data.tasks.unshift({id:crypto.randomUUID(),title,date:$("#taskDate").value,done:false});save();$("#taskInput").value="";$("#taskDate").value="";render();});
document.addEventListener("change",e=>{if(e.target.matches("[data-check]")){const t=data.tasks.find(x=>x.id===e.target.dataset.check);if(t)t.done=e.target.checked;save();render()}});
document.addEventListener("click",e=>{const del=e.target.closest("[data-delete]");if(del){data.tasks=data.tasks.filter(t=>t.id!==del.dataset.delete);save();render()}const cat=e.target.closest("[data-category]");if(cat){category=cat.dataset.category;render()}const f=e.target.closest("[data-filter]");if(f){filter=f.dataset.filter;$$(".filter").forEach(x=>x.classList.toggle("active",x===f));render()}});
$("#addGoalBtn").addEventListener("click",()=>$("#goalDialog").showModal());
$("#goalForm").addEventListener("submit",e=>{e.preventDefault();data.goals.push({id:crypto.randomUUID(),title:$("#goalTitle").value.trim(),category:$("#goalCategory").value,why:$("#goalWhy").value.trim(),next:$("#goalNext").value.trim()});save();e.target.reset();$("#goalDialog").close();render()});
$("#notesArea").value=data.notes||"";$("#notesArea").addEventListener("input",()=>{data.notes=$("#notesArea").value;save();$("#notesStatus").textContent="Saved on this device automatically."});
$("#settingsBtn").addEventListener("click",()=>$("#settingsDialog").showModal());
$("#exportBtn").addEventListener("click",()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="my-life-hq-backup.json";a.click();URL.revokeObjectURL(a.href)});
$("#clearBtn").addEventListener("click",()=>{if(confirm("Delete all goals, tasks, and notes saved in this browser? This cannot be undone unless you exported a backup.")){data={tasks:[],goals:[],notes:""};save();$("#notesArea").value="";render();$("#settingsDialog").close()}});
if("serviceWorker" in navigator && location.protocol!=="file:"){navigator.serviceWorker.register("./sw.js").catch(()=>{})}
render();