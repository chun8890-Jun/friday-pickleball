// 將此處替換成 Apps Script「網頁應用程式」部署網址（結尾 /exec）
const API_URL = "https://script.google.com/macros/s/AKfycbwUQVDkgyaOHOhdJ-60V96wqzL0HquSXV1yhN4rHfSuv0WP1s4zUiD3TAGKapS0Tl_3NA/exec";
let adminToken = sessionStorage.getItem("pickle_admin_token") || "";
const $ = id => document.getElementById(id);
const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = v => {if(!v)return "";const d=new Date(v);return isNaN(d)?String(v):d.toLocaleDateString("zh-TW",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Taipei"});};
function jsonp(params){
  return new Promise((resolve,reject)=>{
    if(!API_URL.startsWith("https://"))return reject(new Error("請先設定 Apps Script 部署網址"));
    const cb="jsonp_"+Date.now()+"_"+Math.random().toString(36).slice(2);
    const script=document.createElement("script");const timer=setTimeout(()=>finish(new Error("連線逾時")),15000);
    function finish(err,data){clearTimeout(timer);delete window[cb];script.remove();err?reject(err):resolve(data);}
    window[cb]=data=>finish(null,data);
    script.onerror=()=>finish(new Error("無法連線 Apps Script，請檢查部署權限及網址"));
    script.src=API_URL+"?"+new URLSearchParams({...params,callback:cb}).toString();document.body.appendChild(script);
  });
}
async function post(data){
  if(!API_URL.startsWith("https://"))throw new Error("請先設定 Apps Script 部署網址");
  const requestId=crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
  // simple form-urlencoded POST avoids CORS preflight; result is retrieved separately via JSONP.
  const body=new URLSearchParams({...data,requestId});
  await fetch(API_URL,{method:"POST",mode:"no-cors",body,headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"}});
  for(let i=0;i<12;i++){
    await new Promise(r=>setTimeout(r,900));
    const result=await jsonp({action:"getResult",requestId});
    if(!result.pending)return result;
  }
  throw new Error("系統尚未回覆，請稍後重新整理確認，避免重複送出。");
}
function show(id){$(id).classList.remove("hidden");}
function hide(id){$(id).classList.add("hidden");}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>hide(b.dataset.close)));
document.querySelectorAll(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.add("hidden")}));
function notice(msg){$("notice").textContent=msg;$("notice").classList.remove("hidden");}
async function loadEvents(){
  $("events").innerHTML='<div class="loading">正在載入場次…</div>';
  try{
    const res=await jsonp({action:"getEvents"});if(!res.ok)throw new Error(res.error||"讀取失敗");
    const events=res.data||[];$("updatedAt").textContent="更新時間："+new Date().toLocaleTimeString("zh-TW");
    if(!events.length){$("events").innerHTML='<div class="loading">目前尚無開放場次，請留意群組公告。</div>';return;}
    $("events").innerHTML=events.map(e=>{
      const closed=e.status!=="open",full=Number(e.confirmed)>=Number(e.capacity);
      return `<article class="event-card"><h3>${esc(e.title||"歡樂打球")}</h3><div class="event-meta"><div>📅 ${esc(dateText(e.date))}（${esc(e.weekday||"")})</div><div>🕒 ${esc(e.startTime)}－${esc(e.endTime)}</div><div>📍 ${esc(e.venue)}</div>${e.description?`<div>ℹ️ ${esc(e.description)}</div>`:""}</div><div class="counts"><span class="pill">正取 ${e.confirmed||0}/${e.capacity}</span><span class="pill wait">候補 ${e.waitlist||0}</span></div><div class="card-actions"><button class="btn primary" ${closed?"disabled":""} onclick="openRegister('${esc(e.eventId)}','${esc(e.title||"歡樂打球")}')">${closed?"已截止":full?"加入候補／報名":"立即報名"}</button><button class="btn secondary" onclick="openCancel('${esc(e.eventId)}')">取消報名</button></div></article>`;
    }).join("");
  }catch(e){$("events").innerHTML=`<div class="loading">${esc(e.message)}</div>`;}
}
window.openRegister=(id,title)=>{$("regEventId").value=id;$("regEventName").textContent=title;$("regResult").textContent="";$("registerForm").reset();$("regEventId").value=id;show("registerModal")};
window.openCancel=id=>{$("cancelEventId").value=id;$("cancelResult").textContent="";$("cancelForm").reset();$("cancelEventId").value=id;show("cancelModal")};
$("registerForm").addEventListener("submit",async e=>{
  e.preventDefault();const btn=e.submitter;btn.disabled=true;$("regResult").textContent="送出中…";
  try{const r=await post({action:"register",eventId:$("regEventId").value,name:$("regName").value,cancelCode:$("regCancelCode").value,level:$("regLevel").value});
    if(!r.ok)throw new Error(r.error);$("regResult").className="result success";$("regResult").textContent=r.message+"\n您的取消碼："+r.cancelCode+"\n請記下此碼，取消報名時需要使用。";$("registerForm").reset();loadEvents();
  }catch(err){$("regResult").className="result error";$("regResult").textContent=err.message;}finally{btn.disabled=false;}
});
$("cancelForm").addEventListener("submit",async e=>{
  e.preventDefault();const btn=e.submitter;btn.disabled=true;$("cancelResult").textContent="處理中…";
  try{const r=await post({action:"cancel",eventId:$("cancelEventId").value,name:$("cancelName").value,cancelCode:$("cancelCode").value});
    if(!r.ok)throw new Error(r.error);$("cancelResult").className="result success";$("cancelResult").textContent=r.message;loadEvents();
  }catch(err){$("cancelResult").className="result error";$("cancelResult").textContent=err.message;}finally{btn.disabled=false;}
});
$("refreshBtn").onclick=loadEvents;$("adminOpen").onclick=()=>show("adminModal");
$("adminLoginBtn").onclick=async()=>{
  const b=$("adminLoginBtn");b.disabled=true;$("adminMessage").textContent="驗證中…";
  try{const r=await post({action:"adminLogin",pin:$("adminPin").value});if(!r.ok)throw new Error(r.error);
    adminToken=r.token;sessionStorage.setItem("pickle_admin_token",adminToken);show("adminPanel");hide("adminLoginBox");$("adminMessage").textContent="登入成功";loadAdminEvents();
  }catch(e){$("adminMessage").className="result error";$("adminMessage").textContent=e.message;}finally{b.disabled=false;}
};
$("logoutBtn").onclick=()=>{adminToken="";sessionStorage.removeItem("pickle_admin_token");hide("adminPanel");show("adminLoginBox");$("adminParticipants").innerHTML="";};
$("eventForm").addEventListener("submit",async e=>{
  e.preventDefault();const b=e.submitter;b.disabled=true;
  try{const r=await post({action:"adminAddEvent",token:adminToken,title:$("evTitle").value,date:$("evDate").value,startTime:$("evStart").value,endTime:$("evEnd").value,venue:$("evVenue").value,capacity:$("evCapacity").value,description:$("evDescription").value});
    if(!r.ok)throw new Error(r.error);$("adminMessage").className="result success";$("adminMessage").textContent=r.message;$("eventForm").reset();$("evTitle").value="週五歡樂打球";$("evStart").value="20:00";$("evEnd").value="22:00";$("evCapacity").value=12;loadEvents();loadAdminEvents();
  }catch(err){$("adminMessage").className="result error";$("adminMessage").textContent=err.message;}finally{b.disabled=false;}
});
async function loadAdminEvents(){
  try{const r=await jsonp({action:"getEvents"});if(!r.ok)throw new Error(r.error);
    $("adminEvents").innerHTML=(r.data||[]).map(e=>`<div class="admin-event"><div class="admin-event-head"><strong>${esc(e.title)} · ${esc(dateText(e.date))}</strong><span class="tag">${e.status==="open"?"開放":"已截止"}</span></div><p>${esc(e.startTime)}－${esc(e.endTime)}｜${esc(e.venue)}｜正取 ${e.confirmed}/${e.capacity}｜候補 ${e.waitlist}</p><div class="card-actions"><button class="btn secondary small" onclick="viewParticipants('${esc(e.eventId)}')">報名名單</button><button class="btn secondary small" onclick="toggleEvent('${esc(e.eventId)}','${e.status==="open"?"closed":"open"}')">${e.status==="open"?"停止報名":"重新開放"}</button><button class="btn danger small" onclick="deleteEvent('${esc(e.eventId)}')">隱藏場次</button></div></div>`).join("")||"目前沒有場次";
  }catch(e){$("adminEvents").textContent=e.message;}
}
window.viewParticipants=async id=>{
  try{
    const r=await jsonp({action:"getParticipants",eventId:id,token:adminToken});
    if(!r.ok)throw new Error(r.error);
    const list=r.data||[];
    $("adminParticipants").dataset.eventId=id;
    const active=list.filter(p=>p.status!=="cancelled");
    const confirmed=active.filter(p=>p.status==="confirmed");
    const waiting=active.filter(p=>p.status==="waitlist");
    const rows=active.map(p=>`<tr>
      <td>${esc(p.name)}</td><td>${esc(p.level||"")}</td>
      <td>${esc(p.status==="confirmed"?"正取":`候補 ${p.queueNo||""}`)}</td>
      <td><button class="btn danger small" onclick="removeRegistration('${esc(p.registrationId)}')">刪除</button></td>
    </tr>`).join("");
    $("adminParticipants").innerHTML=`<h3>報名名單</h3>
      <p>目前正取 <strong>${confirmed.length}</strong> 人｜候補 <strong>${waiting.length}</strong> 人｜總報名 <strong>${active.length}</strong> 人</p>
      <h4>管理員代為報名</h4>
      <form id="adminRegisterForm" class="form-grid">
        <label>球友姓名<input id="adminRegName" required maxlength="40" placeholder="請輸入姓名"></label>
        <label>設定四位數取消碼<input id="adminRegCode" required inputmode="numeric" pattern="[0-9]{4}" minlength="4" maxlength="4" placeholder="請設定4位數字"></label>
        <label>球技程度<select id="adminRegLevel"><option>初學</option><option>初級</option><option>中級</option><option>進階</option><option>不拘</option></select></label>
        <button class="btn primary span2" type="submit">幫球友報名</button>
      </form>
      <button type="button" class="btn danger small" onclick="clearRegistrations()">清空整場報名</button>
      <h4>目前名單</h4>
      ${active.length?`<div class="table-wrap"><table><thead><tr><th>姓名</th><th>程度</th><th>報名狀態</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div>`:"目前尚無報名資料"}`;
    $("adminRegisterForm").addEventListener("submit",async e=>{
      e.preventDefault();const b=e.submitter;b.disabled=true;
      try{
        const result=await post({action:"adminRegister",token:adminToken,eventId:id,name:$("adminRegName").value,cancelCode:$("adminRegCode").value,level:$("adminRegLevel").value});
        if(!result.ok)throw new Error(result.error);
        alert(result.message);await viewParticipants(id);loadAdminEvents();loadEvents();
      }catch(err){alert(err.message);}finally{b.disabled=false;}
    });
  }catch(e){$("adminParticipants").textContent=e.message;}
};
window.removeRegistration=async id=>{
  if(!confirm("確定刪除此筆報名？若是正取，候補第一位會自動遞補。"))return;
  try{
    const r=await post({action:"adminDeleteRegistration",token:adminToken,registrationId:id});
    if(!r.ok)throw new Error(r.error);
    alert(r.message);loadAdminEvents();loadEvents();
    const selected=$("adminParticipants").dataset.eventId;
    if(selected)await viewParticipants(selected);
  }catch(e){alert(e.message);}
};
window.toggleEvent=async(id,status)=>{const evs=await jsonp({action:"getEvents"});const e=evs.data.find(x=>x.eventId===id);if(!e)return;const r=await post({action:"adminUpdateEvent",token:adminToken,eventId:id,date:e.date,startTime:e.startTime,endTime:e.endTime,venue:e.venue,capacity:e.capacity,fee:e.fee,title:e.title,description:e.description,status});if(!r.ok)alert(r.error);loadAdminEvents();loadEvents();};
window.deleteEvent=async id=>{if(!confirm("確定隱藏此場次？既有報名紀錄會保留。"))return;const r=await post({action:"adminDeleteEvent",token:adminToken,eventId:id});if(!r.ok)alert(r.error);loadAdminEvents();loadEvents();};
loadEvents();
window.clearRegistrations=async()=>{
  const id=$("adminParticipants").dataset.eventId;
  if(!id)return alert("請先選擇場次");
  if(!confirm("確定要清空本場所有正取及候補報名嗎？"))return;
  if(!confirm("再次確認：本場所有報名將被取消！"))return;
  try{
    const r=await post({
      action:"adminClearRegistrations",
      token:adminToken,
      eventId:id
    });
    if(!r.ok)throw new Error(r.error);
    alert(r.message);
    await viewParticipants(id);
    loadAdminEvents();
    loadEvents();
  }catch(e){
    alert(e.message);
  }
};
