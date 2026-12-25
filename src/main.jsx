import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import pptxgen from "pptxgenjs";
import "./style.css";

const API = "/api";
const starterPrompts = ["Жасушаның құрылысын түсіндір", "Митоз бен мейоздың айырмашылығы", "Фотосинтез қалай жүреді?", "ДНҚ репликациясын мысалмен түсіндір"];

function App() {
  const [tab, setTab] = useState("chat");
  const [status, setStatus] = useState({ aiConfigured: false });
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [messages, setMessages] = useState([{ role: "assistant", text: "Сәлем! Мен BioGenius AI — биология пәнінің виртуалды көмекшісімін. Қандай тақырыпты бірге зерттейміз?" }]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("Қарапайым түсіндіру");
  const [imagePrompt, setImagePrompt] = useState("Суреттегі биология тапсырмасын түсіндіріп, шешу жолын көрсет.");
  const [imageAnswer, setImageAnswer] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [quizIndex, setQuizIndex] = useState(0);
  const [chosen, setChosen] = useState({});
  const [plan, setPlan] = useState(null);
  const [labStep, setLabStep] = useState(0);
  const [labTopic, setLabTopic] = useState("photosynthesis");
  const [labValue, setLabValue] = useState(50);
  const [showModel, setShowModel] = useState("cell");
  const [voiceState, setVoiceState] = useState("Дауыс режимі дайын");
  const [pdfText, setPdfText] = useState("");

  useEffect(() => { fetch(`${API}/health`).then(r=>r.json()).then(setStatus).catch(()=>{}); }, []);

  async function askAI(text, customMode = mode) {
    if (!text.trim()) return;
    const next = [...messages, { role: "user", text }];
    setMessages(next); setInput(""); setBusy(true); setNotice("");
    try {
      const r = await fetch(`${API}/chat`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ message:text, history:messages.slice(-8), mode:customMode }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Сұрау орындалмады");
      setMessages([...next, { role:"assistant", text:d.answer }]);
    } catch(e) { setMessages([...next, { role:"assistant", text:`${e.message}\n\nAPI кілтін қосу нұсқаулығын README файлынан қараңыз.` }]); }
    finally { setBusy(false); }
  }

  async function analyzeImage(file) {
    if (!file) return;
    setBusy(true); setImageAnswer(""); setNotice("");
    const fd = new FormData(); fd.append("image", file); fd.append("prompt", imagePrompt);
    try {
      const r = await fetch(`${API}/analyze-image`, { method:"POST", body:fd });
      const d = await r.json(); if(!r.ok) throw new Error(d.error);
      setImageAnswer(d.answer);
    } catch(e) { setNotice(e.message); }
    finally { setBusy(false); }
  }

  async function generate(kind) {
    if (!topic.trim()) { setNotice("Алдымен тақырыпты енгізіңіз."); return; }
    setBusy(true); setNotice("");
    try {
      const r = await fetch(`${API}/generate`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ topic, kind, level:"Орташа" }) });
      const d = await r.json(); if(!r.ok) throw new Error(d.error);
      if(kind==="quiz") { setQuiz(d); setQuizIndex(0); setChosen({}); setTab("quiz"); }
      else { setPlan(d); setTab("plan"); }
    } catch(e) { setNotice(e.message); }
    finally { setBusy(false); }
  }

  async function makePresentation() {
    if (!topic.trim()) { setNotice("Презентация тақырыбын енгізіңіз."); return; }
    setBusy(true); setNotice("");
    try {
      const r = await fetch(`${API}/presentation`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({topic}) });
      if(!r.ok) { const d=await r.json(); throw new Error(d.error); }
      const blob = await r.blob(); downloadBlob(blob, `BioGenius-${topic.replace(/\s+/g,"-")}.pptx`);
    } catch(e) { setNotice(e.message); }
    finally { setBusy(false); }
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=name; a.click(); URL.revokeObjectURL(url);
  }

  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setVoiceState("Бұл браузерде дауыс тану қолжетімсіз. Chrome қолданып көріңіз."); return; }
    const rec = new SR(); rec.lang="kk-KZ"; rec.interimResults=false;
    rec.onstart=()=>setVoiceState("Тыңдап тұрмын…");
    rec.onresult=e=>{ const said=e.results[0][0].transcript; setInput(said); setVoiceState(`Танылған мәтін: ${said}`); };
    rec.onerror=()=>setVoiceState("Дауыс тану кезінде қате болды.");
    rec.onend=()=>setVoiceState(s=>s==="Тыңдап тұрмын…"?"Дауыс енгізу аяқталды":s);
    rec.start();
  }
  function speak(text) {
    if(!("speechSynthesis" in window)) return setVoiceState("Дауысқа айналдыру бұл браузерде қолжетімсіз.");
    speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text); u.lang="kk-KZ"; speechSynthesis.speak(u); setVoiceState("Жауап дауыстап оқылып жатыр…");
  }

  function exportPDF() {
    const text = pdfText || messages.map(m => `${m.role==="user"?"Сұрақ":"BioGenius AI"}: ${m.text}`).join("\n\n");
    const html = `<html><head><meta charset="utf-8"><title>BioGenius материал</title><style>body{font-family:Arial,sans-serif;padding:35px;line-height:1.6}h1{color:#147e6d}</style></head><body><h1>BioGenius AI — Биология материалы</h1><pre style="white-space:pre-wrap;font-family:Arial">${escapeHtml(text)}</pre></body></html>`;
    const w=window.open("","_blank"); if(!w){setNotice("PDF басып шығару терезесіне рұқсат беріңіз.");return;}
    w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>w.print(),500);
  }
  function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}


  const labExperiments = {
    photosynthesis: {name:"Фотосинтез", unit:"Жарық қарқындылығы", min:0, max:100, value:labValue, result:Math.round(labValue*0.9+5), resultLabel:"Салыстырмалы фотосинтез қарқындылығы", explanation:"Жарық қарқындылығы артқанда фотосинтез жылдамдығы белгілі бір шекке дейін өседі. Одан кейін басқа факторлар шектеуші болуы мүмкін.", steps:["Өсімдік жапырағын модель ретінде қарастыр.","Жарық қарқындылығын өзгертіп көр.","Нәтиже көрсеткішінің өзгеруін бақыла.","Жарықтан басқа факторлар да әсер ететінін қорытындыла."]},
    osmosis: {name:"Осмос", unit:"Сыртқы ерітінді концентрациясы", min:0, max:100, value:labValue, result:Math.round(100-labValue), resultLabel:"Салыстырмалы су өту көрсеткіші", explanation:"Осмос — судың жартылай өткізгіш мембрана арқылы еріген зат концентрациясы төмен ортадан жоғары ортаға қарай өтуі. Бұл көрсеткіш оқу моделінің шартты нәтижесі.", steps:["Жартылай өткізгіш мембрананы елестет.","Ерітінді концентрациясын өзгертіп көр.","Судың салыстырмалы қозғалысын бақыла.","Осмос бағытын концентрация айырмасымен түсіндір."]},
    enzyme: {name:"Фермент белсенділігі", unit:"Температура (шартты шкала)", min:0, max:100, value:labValue, result:Math.max(0,Math.round(100-Math.abs(labValue-55)*2)), resultLabel:"Салыстырмалы фермент белсенділігі", explanation:"Фермент белсенділігі температураға тәуелді. Әр ферменттің қолайлы температура аралығы бар; шектен тыс жоғары температура фермент құрылымын өзгертуі мүмкін.", steps:["Фермент пен субстраттың әрекеттесуін қарастыр.","Температура параметрін өзгертіп көр.","Белсенділік графигін бақыла.","Ферменттің оңтайлы жағдайын анықта."]},
    respiration: {name:"Жасушалық тыныс алу", unit:"Оттек қолжетімділігі", min:0, max:100, value:labValue, result:Math.round(labValue*0.85+10), resultLabel:"Салыстырмалы энергия түзілуі", explanation:"Аэробты тыныс алу кезінде оттек соңғы электрон қабылдаушы ретінде қатысады. Модельдегі көрсеткіш нақты өлшем емес, құбылысты түсіндіруге арналған.", steps:["Митохондрияның қызметін еске түсір.","Оттек қолжетімділігін өзгертіп көр.","Энергия түзілу көрсеткішін бақыла.","Аэробты тыныс алудың маңызын түсіндір."]},
    genetics: {name:"Генетика", unit:"Доминантты аллель ықтималдығы", min:0, max:100, value:labValue, result:Math.round(labValue), resultLabel:"Шартты ықтималдық (%)", explanation:"Бұл бөлім аллель жиілігі мен тұқымқуалау ықтималдығы арасындағы байланысты көрсетуге арналған қарапайым модель. Нақты есепте генотиптер мен шағылыстыру сызбасы ескеріледі.", steps:["Аллель ұғымын қайтала.","Параметрді өзгертіп көр.","Шартты ықтималдық көрсеткішін бақыла.","Нақты генетикалық есепте генотиптерді бөлек талдау керегін ескер."]},
    blood: {name:"ABO қан топтары", unit:"А және В аллельдерінің шартты үлесі", min:0, max:100, value:labValue, result:Math.round(labValue), resultLabel:"Параметр мәні (%)", explanation:"ABO жүйесінде Iᴬ, Iᴮ және i аллельдері кездеседі. Бұл басқару жолағы нақты қан тобын анықтамайды; тек аллель үлесінің өзгеруін көрсетуге арналған.", steps:["ABO жүйесіндегі үш аллельді қайтала.","Аллель үлесінің параметрін өзгерт.","Шартты көрсеткішті бақыла.","Қан тобын анықтау үшін генотип қажет екенін түсін."]},
    cell: {name:"Жасуша құрылысы", unit:"Мембрана өткізгіштігі", min:0, max:100, value:labValue, result:Math.round(labValue), resultLabel:"Шартты өткізгіштік деңгейі", explanation:"Жасуша мембранасы таңдамалы өткізгіштік қасиетке ие. Нақты заттардың өтуі олардың өлшеміне, зарядына және тасымалдаушы ақуыздарға байланысты.", steps:["Жасушаның негізгі бөліктерін қарастыр.","Мембрана өткізгіштігін өзгертіп көр.","Көрсеткіштің өзгеруін бақыла.","Таңдамалы өткізгіштіктің маңызын түсіндір."]},
    mitosis: {name:"Митоз және мейоз", unit:"Бөліну кезеңін таңдау", min:1, max:4, value:labValue, result:Math.max(1,Math.min(4,Math.round(labValue/25))), resultLabel:"Таңдалған кезең нөмірі", explanation:"Митоз бір жасушадан генетикалық жағынан ұқсас екі жасуша түзеді. Мейоз нәтижесінде хромосома саны екі есе азаятын төрт жасуша пайда болады.", steps:["Митоз бен мейоздың мақсатын салыстыр.","Кезең параметрін өзгертіп көр.","Кезең нөмірін бақыла.","Хромосома санының өзгерісін түсіндір."]},
    ecosystem: {name:"Экожүйе", unit:"Өндірушілердің шартты саны", min:0, max:100, value:labValue, result:Math.round(labValue*0.7+10), resultLabel:"Қоректік тізбектің шартты тұрақтылығы", explanation:"Экожүйеде өндірушілер, тұтынушылар және ыдыратушылар өзара байланысады. Бір топтағы өзгеріс қоректік тордың басқа бөліктеріне әсер етуі мүмкін.", steps:["Қоректік тізбектегі өндірушілерді анықта.","Өндірушілер санын өзгертіп көр.","Шартты тұрақтылық көрсеткішін бақыла.","Қоректік байланыстардың маңызын түсіндір."]},
    circulation: {name:"Қанайналым", unit:"Жүрек соғу жиілігі (шартты мән)", min:40, max:160, value:labValue, result:Math.round(labValue), resultLabel:"Жүрек соғу жиілігі (модель мәні)", explanation:"Жүрек соғу жиілігі ағзаның жағдайына және көптеген физиологиялық факторларға байланысты. Бұл модель медициналық өлшеу немесе диагноз қою құралы емес.", steps:["Жүректің қан айдау қызметін еске түсір.","Шартты жиілікті өзгертіп көр.","Көрсеткішті бақыла.","Модель нақты медициналық бағалау емес екенін ескер."]}
  };
  const activeLab = labExperiments[labTopic];
  const nav = [
    ["chat","message-circle","AI мұғалім"],["image","image","Фото тапсырма"],["quiz","brain","Тест және ойын"],["lab","flask-conical","Виртуалды зертхана"],["model","box","3D модель"],["plan","calendar","Оқу жоспары"],["export","files","Материал жасау"]
  ];
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">B<span>✦</span></div><div><b>BioGenius</b><small>AI BIOLOGY ASSISTANT</small></div></div>
      <div className="side-label">БАСТЫ МӘЗІР</div>
      {nav.map(([id,icon,label])=><button key={id} className={`nav-item ${tab===id?"active":""}`} onClick={()=>{setTab(id);setNotice("");}}><span className="nav-icon">{iconText(icon)}</span>{label}</button>)}
      <div className="sidebar-bottom"><div className={`status-dot ${status.aiConfigured?"online":""}`}></div><div><b>{status.aiConfigured?"AI қосылған":"AI бапталмаған"}</b><small>{status.aiConfigured?"Жүйе жұмысқа дайын":"API кілті қажет"}</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand">🧬 BioGenius AI</div><div className="crumb">Биология / <b>{nav.find(n=>n[0]===tab)?.[2]||"Көмекші"}</b></div><div className="top-right"><span className="online-pill"><i/> AI көмекші</span><div className="avatar">BG</div></div></header>
      <section className="content">
        {notice && <div className="notice">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
        {tab==="chat" && <><div className="page-heading"><div><div className="eyebrow">ЖЕКЕ БИОЛОГИЯ МҰҒАЛІМІҢ</div><h1>Сәлем! Нені үйренеміз?</h1><p>Сұрағыңды қой — мен оны әртүрлі тәсілмен түсіндіремін.</p></div><div className="hero-orb">🧬</div></div>
          <div className="mode-row"><label>ТҮСІНДІРУ ӘДІСІ</label><select value={mode} onChange={e=>setMode(e.target.value)}><option>Қарапайым түсіндіру</option><option>Ғылыми түсіндіру</option><option>Өмірлік мысалмен</option><option>Салыстыру арқылы</option><option>Емтиханға дайындық</option><option>Қысқаша конспект</option></select></div>
          <div className="chat-card"><div className="chat-messages">{messages.map((m,i)=><div key={i} className={`message ${m.role}`}><div className="msg-avatar">{m.role==="assistant"?"🧬":"СЕН"}</div><div className="msg-body"><div className="msg-name">{m.role==="assistant"?"BioGenius AI":"Сен"}</div><div className="msg-text">{m.text}</div>{m.role==="assistant"&&<button className="tiny-action" onClick={()=>speak(m.text)}>🔊 Дауыстап оқу</button>}</div></div>)}{busy&&<div className="typing">BioGenius жауап дайындап жатыр<span>•••</span></div>}</div>
            <div className="suggestions">{starterPrompts.map(p=><button key={p} onClick={()=>askAI(p)}>{p} ↗</button>)}</div>
            <div className="composer"><button className="mic-btn" title="Дауыспен енгізу" onClick={startVoice}>🎙</button><input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&askAI(input)} placeholder="Биология туралы сұрағыңды жаз..." /><button className="send-btn" disabled={busy||!input.trim()} onClick={()=>askAI(input)}>Жіберу ↑</button></div><div className="voice-hint">{voiceState}</div>
          </div></>}
        {tab==="image" && <><Heading eyebrow="КӨР · ТАЛДА · ТҮСІН" title="Фото арқылы тапсырма шешу" desc="Биология тапсырмасының, оқулық бетін немесе сызбаның суретін жүкте."/><div className="panel upload-panel"><div className="upload-icon">📷</div><h3>Суретті осында таңда</h3><p>PNG, JPG форматтары · 8 МБ дейін</p><label className="primary-btn">Сурет жүктеу<input type="file" accept="image/*" hidden onChange={e=>analyzeImage(e.target.files[0])}/></label><textarea value={imagePrompt} onChange={e=>setImagePrompt(e.target.value)} placeholder="Ботқа қосымша нұсқау бер..." /></div>{busy&&<Loader/>}{imageAnswer&&<div className="panel answer-panel"><h3>🧠 AI талдауы</h3><pre>{imageAnswer}</pre><button className="secondary-btn" onClick={()=>speak(imageAnswer)}>🔊 Дауыстап оқу</button></div>}</>}
        {tab==="quiz" && <><Heading eyebrow="БІЛІМІҢДІ ТЕКСЕР" title="BioQuiz — білім ойыны" desc="Тақырыпты енгіз. AI саған жеке тест дайындайды."/><TopicBox topic={topic} setTopic={setTopic} busy={busy} action={()=>generate("quiz")} button="Тест құрастыру"/>{quiz&&<Quiz quiz={quiz} quizIndex={quizIndex} setQuizIndex={setQuizIndex} chosen={chosen} setChosen={setChosen}/>}</>}
        {tab==="lab" && <><Heading eyebrow="ЗЕРТТЕУ АЛАҢЫ" title="Виртуалды зертхана" desc="Параметрді өзгертіп, биологиялық құбылыстың моделін зертте."/>
          <div className="lab-layout">
            <div className="panel lab-catalog">
              <div className="lab-panel-title"><span>ЗЕРТХАНА КАТАЛОГЫ</span><b>{Object.keys(labExperiments).length} тәжірибе</b></div>
              {Object.entries(labExperiments).map(([key,item],i)=><button key={key} className={`lab-choice ${labTopic===key?"active":""}`} onClick={()=>{setLabTopic(key);setLabStep(0);setLabValue(50);}}><span className="lab-choice-number">{String(i+1).padStart(2,"0")}</span><span><b>{item.name}</b><small>Интерактивті модель</small></span><span className="lab-chevron">›</span></button>)}
            </div>
            <div className="lab-main">
              <div className="panel lab-experiment">
                <div className="lab-experiment-head"><div><div className="eyebrow">ИНТЕРАКТИВТІ ТӘЖІРИБЕ</div><h2>{activeLab.name}</h2></div><span className="lab-live-dot">● Модель белсенді</span></div>
                <p className="lab-intro">Бір параметрді өзгертіп, модель нәтижесін бақыла. Бұл — оқу мақсатындағы шартты симуляция.</p>
                <div className="lab-control">
                  <div className="lab-control-label"><label>{activeLab.unit}</label><strong>{labValue}{labTopic==="circulation"?" соғ/мин":labTopic==="mitosis"?" кезең":"%"}</strong></div>
                  <input type="range" min={activeLab.min} max={activeLab.max} value={labValue} onChange={e=>setLabValue(Number(e.target.value))}/>
                  <div className="range-ends"><span>{activeLab.min}</span><span>{activeLab.max}</span></div>
                </div>
                <div className="lab-result">
                  <div><span className="eyebrow">МОДЕЛЬ НӘТИЖЕСІ</span><h3>{activeLab.result}{labTopic==="circulation"?" соғ/мин":labTopic==="mitosis"?" кезең":"%"}</h3><p>{activeLab.resultLabel}</p></div>
                  <div className="result-ring" style={{"--progress":`${Math.max(5,Math.min(100,activeLab.result))}%`}}><b>{activeLab.result}</b></div>
                </div>
                <div className="lab-scale"><div style={{width:`${Math.max(3,Math.min(100,activeLab.result))}%`}}/></div>
                <div className="lab-explanation"><b>Ғылыми түсіндірме</b><p>{activeLab.explanation}</p></div>
                <div className="lab-disclaimer">Ескерту: көрсеткіштер оқу моделіне арналған, нақты зертханалық немесе медициналық өлшем емес.</div>
              </div>
              <div className="panel lab-protocol">
                <div className="eyebrow">ЗЕРТТЕУ ПРОТОКОЛЫ</div><h3>Тәжірибені орындау</h3>
                <div className="step-list">{activeLab.steps.map((step,i)=><button key={i} className={labStep===i?"selected":""} onClick={()=>setLabStep(i)}><span>{i+1}</span>{step}</button>)}</div>
                <div className="fact-box"><b>{`${labStep+1}-кезең`}</b><p>{activeLab.steps[labStep]}</p></div>
                <button className="secondary-btn lab-reset" onClick={()=>{setLabValue(50);setLabStep(0);}}>↺ Бастапқы мәнге қайтару</button>
              </div>
            </div>
          </div></>}
        {tab==="model" && <><Heading eyebrow="КӨЛЕМДІ ЗЕРТТЕУ" title="3D биологиялық модельдер" desc="Модельді тышқанмен бұрып, кеңістікте зерттеуге болады."/><div className="panel model-panel"><div className="model-toolbar">{[{id:"cell",name:"Жануар жасушасы"},{id:"plant",name:"Өсімдік жасушасы"},{id:"dna",name:"ДНҚ"},{id:"heart",name:"Жүрек"},{id:"brain",name:"Ми"},{id:"lungs",name:"Өкпе"},{id:"digest",name:"Ас қорыту жүйесі"},{id:"nephron",name:"Нефрон"},{id:"neuron",name:"Нейрон"},{id:"chromosome",name:"Хромосома"},{id:"skeleton",name:"Қаңқа"},{id:"mitochondria",name:"Митохондрия"}].map(m=><button key={m.id} className={showModel===m.id?"selected":""} onClick={()=>setShowModel(m.id)}>{m.name}</button>)}</div><ThreeModel type={showModel}/><p className="model-note">Модельді сүйреп айналдырыңыз, scroll арқылы жақындатыңыз. Бұл — оқу мақсатындағы сызбалық 3D модельдер.</p></div></>}
        {tab==="plan" && <><Heading eyebrow="ЖЕКЕ ДАМУ ЖОЛЫ" title="Сенің оқу жоспарың" desc="Мақсатың мен тақырыбыңа сай бес күндік оқу жоспарын жаса."/><TopicBox topic={topic} setTopic={setTopic} busy={busy} action={()=>generate("plan")} button="Жоспар жасау"/>{plan&&<div className="panel plan-panel"><h2>{plan.title}</h2>{plan.days?.map((d,i)=><div className="plan-day"><div className="day-num">{i+1}</div><div><b>{d.day} · {d.minutes} минут</b><p>{d.goal}</p><ul>{d.tasks?.map(t=><li>{t}</li>)}</ul></div></div>)}</div>}</>}
        {tab==="export" && <><Heading eyebrow="ОҚУ МАТЕРИАЛЫН ДАЙЫНДАУ" title="PDF және презентация" desc="Өзіңе қажетті тақырыпты енгізіп, оқу материалын дайында."/><div className="panel export-panel"><label>Тақырып</label><input className="topic-input" value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Мысалы: Генетика негіздері"/><div className="export-actions"><button className="primary-btn" onClick={makePresentation} disabled={busy}>📊 PowerPoint жасау</button><button className="secondary-btn" onClick={exportPDF}>📄 PDF / Басып шығару</button></div><label className="mt">PDF материалына қосымша мәтін</label><textarea value={pdfText} onChange={e=>setPdfText(e.target.value)} placeholder="Конспектіні осында енгіз немесе бос қалдыр — чат тарихы қолданылады."/><p className="muted">PDF батырмасы браузердің «Басып шығару → PDF ретінде сақтау» қызметін қолданады. PowerPoint AI арқылы жасалады.</p></div></>}
        <footer>BioGenius AI <span>•</span> Биологияны түсіну — оңай әрі қызықты.</footer>
      </section>
    </main>
  </div>;
}

function Heading({eyebrow,title,desc}) { return <div className="section-heading"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>; }
function TopicBox({topic,setTopic,busy,action,button}) { return <div className="panel topic-box"><label>Биология тақырыбы</label><input className="topic-input" value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Мысалы: Фотосинтез, генетика, жасуша..."/><button className="primary-btn" onClick={action} disabled={busy}>{busy?"Дайындалып жатыр...":button}</button></div>; }
function Loader(){return <div className="panel"><div className="typing">AI материал дайындап жатыр•••</div></div>}
function Quiz({quiz,quizIndex,setQuizIndex,chosen,setChosen}) {
  const [finished,setFinished]=useState(false);
  const q=quiz.questions?.[quizIndex]; if(!q)return null;
  const selected=chosen[quizIndex];
  const score=quiz.questions.filter((x,i)=>chosen[i]===x.answer).length;
  return <div className="panel quiz-panel"><div className="quiz-top"><span>СҰРАҚ {quizIndex+1} / {quiz.questions.length}</span><span>{score} ұпай</span></div><div className="progress"><i style={{width:`${(quizIndex+1)/quiz.questions.length*100}%`}}/></div><h2>{finished?"Тест нәтижесі":q.question}</h2>{!finished&&<div className="answers">{q.options.map((o,i)=><button disabled={selected!==undefined} className={selected===i?(i===q.answer?"correct":"wrong"):""} onClick={()=>setChosen({...chosen,[quizIndex]:i})}><span>{String.fromCharCode(65+i)}</span>{o}</button>)}</div>}{selected!==undefined&&!finished&&<div className="explanation"><b>{selected===q.answer?"Дұрыс жауап!":"Қайта қарап көр!"}</b><p>{q.explanation}</p></div>}{finished?<div className="result-score"><strong>{score} / {quiz.questions.length}</strong><p>{score===quiz.questions.length?"Керемет нәтиже!":"Жақсы жұмыс! Қайталап оқып көр."}</p><button className="primary-btn" onClick={()=>{setQuizIndex(0);setChosen({});setFinished(false)}}>Қайта тапсыру</button></div>:<div className="quiz-controls"><button className="secondary-btn" disabled={quizIndex===0} onClick={()=>setQuizIndex(quizIndex-1)}>Артқа</button><button className="primary-btn" disabled={selected===undefined} onClick={()=>quizIndex===quiz.questions.length-1?setFinished(true):setQuizIndex(quizIndex+1)}>{quizIndex===quiz.questions.length-1?"Нәтижені көру":"Келесі сұрақ"}</button></div>}</div>;
}
function ThreeModel({type}) {
 const mount=useRef(null);
 useEffect(()=>{
  const el=mount.current;if(!el)return;
  const scene=new THREE.Scene();scene.background=new THREE.Color("#111c2d");
  const camera=new THREE.PerspectiveCamera(45,el.clientWidth/390,.1,100);camera.position.z=7;
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(el.clientWidth,390);el.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff,1.5));const light=new THREE.PointLight(0xffffff,2);light.position.set(3,4,5);scene.add(light);
  const g=new THREE.Group();scene.add(g);
  const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.4});
  const ball=(x,y,z,r,c,sx=1,sy=1,sz=1)=>{let m=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),mat(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);};
  const line=(a,b,r,c)=>{let d=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));let m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),10),mat(c));m.position.copy(new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());g.add(m);};
  const ring=(y,R,c)=>{let m=new THREE.Mesh(new THREE.TorusGeometry(R,.09,10,40),mat(c));m.position.y=y;g.add(m);};
  if(type==="cell"||type==="plant"){let shell=new THREE.Mesh(new THREE.SphereGeometry(2,36,24),new THREE.MeshPhysicalMaterial({color:type==="plant"?0x55c878:0x39c5a3,transparent:true,opacity:.2,side:THREE.DoubleSide}));g.add(shell);if(type==="plant"){let w=new THREE.Mesh(new THREE.BoxGeometry(3.4,3.4,2.8),new THREE.MeshBasicMaterial({color:0x64d98b,wireframe:true}));g.add(w);}ball(0,0,0,.7,0x9b83ff);for(let i=0;i<9;i++){let a=i*2.4;ball(Math.cos(a)*1.3,Math.sin(a)*1.2,Math.sin(a)*.4,.15,i%2?0xf3c969:0x58a6ff);}}
  else if(type==="dna"||type==="chromosome"){for(let i=0;i<32;i++){let y=-2+i*.125,a=i*.28,x=Math.sin(a)*.9,z=Math.cos(a)*.5;if(type==="dna"){ball(x,y,z,.09,0x58a6ff);ball(-x,y,-z,.09,0xf3c969);if(i%3===0)line([x,y,z],[-x,y,-z],.025,0xe5eaf2);}else{ball(Math.sin(a)*.5,y,0,.2,0x9b83ff);ball(-Math.sin(a)*.5,y,0,.2,0x58a6ff);}}}
  else if(type==="heart"){ball(-.4,.2,0,.7,0xe85b70,1,.9,.8);ball(.4,.2,0,.7,0xe85b70,1,.9,.8);ball(0,-.55,0,.75,0xe85b70,.7,1.2,.8);line([-.35,.7,0],[-.45,1.7,0],.16,0xd95a65);line([.35,.7,0],[.55,1.6,0],.16,0x4b9bd4);}
  else if(type==="brain"){for(let i=0;i<12;i++){let a=i*Math.PI/6;ball(Math.cos(a)*.65,Math.sin(a)*.65,0,.55,0xd98caf,1,.9,.8);}line([0,-.6,0],[0,-1.6,0],.2,0xd98caf);}
  else if(type==="lungs"){ball(-.8,0,0,.9,0xd987a5,.75,1.3,.7);ball(.8,0,0,.9,0xd987a5,.75,1.3,.7);line([0,1.8,0],[0,.4,0],.17,0xd6e0ee);line([0,.5,0],[-.65,-.1,0],.1,0xd6e0ee);line([0,.5,0],[.65,-.1,0],.1,0xd6e0ee);}
  else if(type==="digest"){line([0,1.8,0],[0,.5,0],.17,0xd6a36d);ball(.45,.2,0,.48,0x8fcf83,1.2,.7,.8);ring(-.65,.75,0xe7a45d);ring(-.65,.48,0xe7a45d);line([0,.5,0],[.2,-.3,0],.1,0xd6a36d);}
  else if(type==="nephron"){for(let i=0;i<8;i++){let a=i*.78;ball(Math.cos(a)*.5,Math.sin(a)*.5,0,.22,0xd987a5);}ring(-.1,.72,0x58a6ff);line([0,1.1,0],[0,.7,0],.12,0x4b9bd4);line([0,-.7,0],[0,-1.7,0],.12,0xe7a45d);}
  else if(type==="neuron"){ball(0,0,0,.42,0xf3c969);for(let i=0;i<8;i++){let a=i*Math.PI/4,x=Math.cos(a),y=Math.sin(a);line([0,0,0],[x,y,0],.06,0xf3c969);line([x,y,0],[x*1.7,y*1.5,0],.035,0xf3c969);}line([.3,-.2,0],[2,-1.3,0],.07,0x58a6ff);}
  else if(type==="skeleton"){ball(0,1.8,0,.35,0xe7e3d8);line([0,1.4,0],[0,-1.4,0],.13,0xe7e3d8);for(let y of [.8,.35,-.1,-.55])ring(y,.7,0xe7e3d8);line([0,.8,0],[-1.2,.1,0],.09,0xe7e3d8);line([0,.8,0],[1.2,.1,0],.09,0xe7e3d8);line([0,-1.1,0],[-.65,-2,0],.11,0xe7e3d8);line([0,-1.1,0],[.65,-2,0],.11,0xe7e3d8);}
  else if(type==="mitochondria"){let m=new THREE.Mesh(new THREE.SphereGeometry(1.4,32,24),new THREE.MeshStandardMaterial({color:0xe7a45d,wireframe:true}));m.scale.set(1.5,.75,.65);g.add(m);for(let i=0;i<6;i++){let t=new THREE.Mesh(new THREE.TorusGeometry(.4,.07,10,32),mat(0x9b83ff));t.position.set(-.8+i*.3,Math.sin(i)*.3,0);g.add(t);}}
  let drag=false,px=0,py=0;const down=e=>{drag=true;px=e.clientX;py=e.clientY;},move=e=>{if(!drag)return;g.rotation.y+=(e.clientX-px)*.008;g.rotation.x+=(e.clientY-py)*.008;px=e.clientX;py=e.clientY;},up=()=>drag=false,wheel=e=>camera.position.z=Math.max(3.5,Math.min(10,camera.position.z+e.deltaY*.008));
  renderer.domElement.addEventListener("pointerdown",down);window.addEventListener("pointermove",move);window.addEventListener("pointerup",up);renderer.domElement.addEventListener("wheel",wheel);
  let frame;const animate=()=>{frame=requestAnimationFrame(animate);if(!drag)g.rotation.y+=.002;renderer.render(scene,camera);};animate();
  const resize=()=>{if(!el.clientWidth)return;camera.aspect=el.clientWidth/390;camera.updateProjectionMatrix();renderer.setSize(el.clientWidth,390);};window.addEventListener("resize",resize);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener("resize",resize);window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up);renderer.dispose();if(el.contains(renderer.domElement))el.removeChild(renderer.domElement);};
 },[type]);
 return <div className="three-mount" ref={mount}/>;
}
function iconText(icon){return ({ "message-circle":"✦","image":"▧","brain":"◉","flask-conical":"⚗","box":"◇","calendar":"▦","files":"▤"})[icon]||"•";}
createRoot(document.getElementById("root")).render(<App/>);
