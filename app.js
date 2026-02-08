// Orçamento em etapas — v3 (UI mais legível + câmbio separado + turbo esconde coletor dimensionado)
const moneyBR = (v) => "R$ " + Math.round(v).toLocaleString("pt-BR");

const PRICES = {
  remocao_3_6: 6000,
  remocao_8_16: 9000,
  turbina: 16000,
  radiador_1fan: 8000,
  radiador_2fan: 16000,
  radiador_oleo: 12000,
  intercooler: 12000,
  cabecote: 16000,
  comando: 12000,
  fueltech: 20000,
  cambio: 16000,
  coletor_escape: 16000,
  downpipe: 12000,
  cai: 12000,
  booster: 4000,
  plenum_1: 12000,
  plenum_2: 16000,
  itb_1: 16000,
  itb_2: 20000,
  bomba_gti8: 3000,
  bomba_mcd12: 6000,
  bomba_full18: 9000,
  bico_42: 750,
  bico_65: 1000,
  bico_80: 1500,
  bico_120: 2500,
  bico_170: 4000,
};

const FORGED_BY_CYL = { 1:4000,2:8000,3:12000,4:16000,5:20000,6:24000,8:32000,10:40000,12:48000,16:64000 };
const forgedPrice = (cyl) => FORGED_BY_CYL[cyl] ?? (4000 * cyl);

const MORAL = {
  intercooler: 20,
  cai: 20,
  downpipe: 20,
  pistao: 25,
  biela: 25,
  cabecote: 25,
  comando: 25,
  radiador: 25,
  turbina: 25,
  radiador_oleo: 25,
  cambio: 25,
  coletores: 25,
  fueltech: 25,
  coletor_escape: 25,
  booster_button: 50,
  booster_gear: 100,
};

const state = {
  step: 0,
  cylinders: 4,
  setup: null, // turbo | aspirado

  forge_pistao: false,
  forge_biela: false,

  comp_cabecote: false,
  comp_comando: false,
  comp_fueltech: false,
  comp_cambio: "original",
  comp_coletor_escape: false,
  comp_downpipe: false,
  comp_cai: false,
  comp_booster: "none",

  refr_radiador: "original",
  refr_radiador_oleo: false,
  refr_intercooler: false,

  intake_choice: null,
  intake_banks: 0,

  pump_model: "none",
  pump_qty: 0,

  injector_lb: null,
};

const items = new Map();

const steps = [
  { name: "Quantidade de cilindros", hint: "Digite a quantidade (máx 16)." },
  { name: "Forjar", hint: "Escolha pistão e/ou biela." },
  { name: "Setup", hint: "Escolha Turbo ou Aspirado." },
  { name: "Componentes do motor", hint: "Selecione o que vai entrar." },
  { name: "Refrigeração", hint: "Radiador, radiador de óleo e intercooler." },
  { name: "Admissão", hint: "Plenum (turbo) ou ITB (aspirado)." },
  { name: "Bombas de combustível", hint: "Modelo + quantidade (máx 5)." },
  { name: "Bicos injetores", hint: "Modelo (unitário). Quantidade = coletor." },
  { name: "Resumo", hint: "Total e moral necessária. Salve em PDF." },
];

const $ = (id) => document.getElementById(id);
const els = {
  pillStep: $("pillStep"),
  stepName: $("stepName"),
  stepHint: $("stepHint"),
  barFill: $("barFill"),
  dotsWrap: $("dots"),
  stepBody: $("stepBody"),
  miniHint: $("miniHint"),

  btnBack: $("btnBack"),
  btnNext: $("btnNext"),
  btnReset: $("btnReset"),
  btnPrint: $("btnPrint"),

  receiptBody: $("receiptBody"),
  btnCopyMini: $("btnCopyMini"),

  kSetup: $("kSetup"),
  kCyl: $("kCyl"),
  kTotal: $("kTotal"),
  kMoral: $("kMoral"),
  kInjectQty: $("kInjectQty"),
  kInjectModel: $("kInjectModel"),
};

function initDots(){
  els.dotsWrap.innerHTML = "";
  for (let i=0;i<steps.length;i++){
    const d = document.createElement("span");
    d.className = "dot" + (i===0 ? " active" : "");
    els.dotsWrap.appendChild(d);
  }
}
initDots();

const clampInt = (n,min,max) => {
  n = Number.isFinite(n) ? Math.trunc(n) : min;
  return Math.max(min, Math.min(max, n));
};

function setItem(key, name, price, moral=0, qty=null, unit=null){
  items.set(key, { name, price, moral, qty, unit });
}
function delItem(key){ items.delete(key); }

function recalcRemoval(){
  delItem("remocao");
  const c = state.cylinders;
  let p = (c >= 3 && c <= 6) ? PRICES.remocao_3_6 : PRICES.remocao_8_16;
  if (c <= 2) p = PRICES.remocao_3_6;
  setItem("remocao", "Remoção do motor", p, 0);
}
function recalcForged(){
  state.forge_pistao ? setItem("pistao","Pistão forjado", forgedPrice(state.cylinders), MORAL.pistao) : delItem("pistao");
  state.forge_biela ? setItem("biela","Biela forjada", forgedPrice(state.cylinders), MORAL.biela) : delItem("biela");
}
function recalcSetup(){
  (state.setup === "turbo")
    ? setItem("turbina","Turbo regulável", PRICES.turbina, MORAL.turbina)
    : delItem("turbina");
}
function recalcComponents(){
  state.comp_cabecote ? setItem("cabecote","Cabeçote Preparado (Todos)", PRICES.cabecote, MORAL.cabecote) : delItem("cabecote");
  state.comp_comando ? setItem("comando","Comando Preparado (Todos)", PRICES.comando, MORAL.comando) : delItem("comando");
  state.comp_fueltech ? setItem("fueltech","FuelTech", PRICES.fueltech, MORAL.fueltech) : delItem("fueltech");

  if (state.comp_cambio === "manual" || state.comp_cambio === "auto"){
    setItem("cambio", `Câmbio (${state.comp_cambio === "manual" ? "Manual" : "Automático"})`, PRICES.cambio, MORAL.cambio);
  } else delItem("cambio");

  // Pedido: turbo NÃO mostra coletor dimensionado
  if (state.setup === "turbo"){
    state.comp_coletor_escape = false;
    delItem("coletor_escape");
  } else {
    state.comp_coletor_escape
      ? setItem("coletor_escape","Coletor de escape dimensionado", PRICES.coletor_escape, MORAL.coletor_escape)
      : delItem("coletor_escape");
  }

  if (state.setup === "turbo" && state.comp_downpipe){
    setItem("downpipe","Downpipe", PRICES.downpipe, MORAL.downpipe);
  } else delItem("downpipe");

  state.comp_cai ? setItem("cai","Cold Air Intake", PRICES.cai, MORAL.cai) : delItem("cai");

  if (state.comp_booster === "button"){
    setItem("booster","Booster Controller (por botão)", PRICES.booster, MORAL.booster_button);
  } else if (state.comp_booster === "gear"){
    setItem("booster","Booster Controller (por marcha)", PRICES.booster, MORAL.booster_gear);
  } else delItem("booster");
}
function recalcCooling(){
  delItem("radiador");
  if (state.refr_radiador === "1fan"){
    setItem("radiador","Radiador (Alumínio 1 fan)", PRICES.radiador_1fan, MORAL.radiador);
  } else if (state.refr_radiador === "2fan"){
    setItem("radiador","Radiador (Alumínio 2 fans)", PRICES.radiador_2fan, MORAL.radiador);
  }
  state.refr_radiador_oleo ? setItem("radiador_oleo","Radiador de óleo", PRICES.radiador_oleo, MORAL.radiador_oleo) : delItem("radiador_oleo");
  state.refr_intercooler ? setItem("intercooler","Intercooler", PRICES.intercooler, MORAL.intercooler) : delItem("intercooler");
}
function recalcIntake(){
  delItem("admissao");
  state.intake_banks = 0;
  if (!state.intake_choice) return;

  const map = {
    plenum_1: ["Plenum 1 bancada", PRICES.plenum_1, 1],
    plenum_2: ["Plenum 2 bancadas", PRICES.plenum_2, 2],
    itb_1: ["ITB 1 bancada", PRICES.itb_1, 1],
    itb_2: ["ITB 2 bancadas", PRICES.itb_2, 2],
  };
  const [name, price, banks] = map[state.intake_choice];
  state.intake_banks = banks;
  setItem("admissao", name, price, MORAL.coletores);
}
function pumpUnitPrice(){
  if (state.pump_model === "gti8") return PRICES.bomba_gti8;
  if (state.pump_model === "mcd12") return PRICES.bomba_mcd12;
  if (state.pump_model === "full18") return PRICES.bomba_full18;
  return 0;
}
function recalcPumps(){
  delItem("bomba");
  if (state.pump_model === "none" || state.pump_qty <= 0) return;
  const unit = pumpUnitPrice();
  const nameMap = { gti8:"GTI 8 bar", mcd12:"MCD 12 bar", full18:"GTI Full 18 bar" };
  setItem("bomba", `Bomba de combustível (${nameMap[state.pump_model]})`, unit * state.pump_qty, 0, `${state.pump_qty}x`, moneyBR(unit) + " / cada");
}
function injectorUnitPrice(){
  if (state.injector_lb === 42) return PRICES.bico_42;
  if (state.injector_lb === 65) return PRICES.bico_65;
  if (state.injector_lb === 80) return PRICES.bico_80;
  if (state.injector_lb === 120) return PRICES.bico_120;
  if (state.injector_lb === 170) return PRICES.bico_170;
  return 0;
}
function injectorQty(){
  if (state.intake_banks === 1) return state.cylinders;
  if (state.intake_banks === 2) return state.cylinders * 2;
  return 0;
}
function recalcInjectors(){
  delItem("bicos");
  if (!state.injector_lb) return;
  const qty = injectorQty();
  const unit = injectorUnitPrice();
  setItem("bicos", `Bico de ${state.injector_lb} LB/H`, unit * qty, 0, `${qty}x`, moneyBR(unit) + " / cada");
}

function totalAll(){ let t=0; for (const it of items.values()) t += it.price; return t; }
function moralAll(){ let m=0; for (const it of items.values()) m += (it.moral || 0); return m; }

function renderPanel(){
  els.kCyl.textContent = `${state.cylinders} cilindros`;
  els.kSetup.textContent = state.setup ? (state.setup === "turbo" ? "TURBO" : "ASPIRADO") : "—";
  els.kTotal.textContent = moneyBR(totalAll());
  els.kMoral.textContent = String(moralAll());

  if (state.injector_lb && injectorQty() > 0){
    els.kInjectQty.textContent = `${injectorQty()}x`;
    els.kInjectModel.textContent = `${state.injector_lb} LB/H`;
  } else {
    els.kInjectQty.textContent = "—";
    els.kInjectModel.textContent = "—";
  }

  els.receiptBody.innerHTML = "";
  if (items.size === 0){
    const empty = document.createElement("div");
    empty.className = "rLine";
    empty.innerHTML = `<div><div class="rName">Nenhum item</div><div class="rQty">—</div></div><div class="rPrice">${moneyBR(0)}</div>`;
    els.receiptBody.appendChild(empty);
    return;
  }

  for (const it of items.values()){
    const div = document.createElement("div");
    div.className = "rLine";
    const qtyLine = it.qty ? `${it.qty}${it.unit ? " • " + it.unit : ""}` : "";
    div.innerHTML = `
      <div>
        <div class="rName">${it.name}</div>
        <div class="rQty">${qtyLine || (it.moral ? `Moral +${it.moral}` : "—")}</div>
      </div>
      <div class="rPrice">${moneyBR(it.price)}</div>
    `;
    els.receiptBody.appendChild(div);
  }
}

function stepIsValid(step){
  if (step === 2) return state.setup === "turbo" || state.setup === "aspirado";
  if (step === 5) return !!state.intake_choice;
  return true;
}
function updateNextState(){
  const ok = stepIsValid(state.step);
  els.btnNext.disabled = !ok;
  els.miniHint.textContent = ok ? "" : (state.step === 2 ? "Escolhe Turbo ou Aspirado pra continuar." : "Escolhe um coletor pra continuar.");
}

function setStep(n){
  state.step = clampInt(n, 0, steps.length-1);
  els.pillStep.textContent = `Etapa ${state.step + 1}/${steps.length}`;
  els.stepName.textContent = steps[state.step].name;
  els.stepHint.textContent = steps[state.step].hint;
  els.barFill.style.width = ((state.step+1)/steps.length)*100 + "%";

  const ds = [...els.dotsWrap.querySelectorAll(".dot")];
  ds.forEach((d,i)=> d.classList.toggle("active", i===state.step));

  els.btnBack.disabled = state.step===0;
  els.btnNext.textContent = state.step===steps.length-1 ? "Fechar" : "Continuar";

  renderStep();
  updateNextState();
}

function itemCheckbox({id, checked, title, meta, priceText}){
  return `
    <label class="item" for="${id}">
      <div class="ctrl">
        <input class="visuallyHidden" type="checkbox" id="${id}" ${checked?"checked":""}/>
        <span class="box" aria-hidden="true"></span>
        <div class="text">
          <div class="itemTitle">${title}</div>
          <div class="itemMeta">${meta}</div>
        </div>
        <div class="price">${priceText}</div>
      </div>
    </label>
  `;
}
function itemRadio({name, value, checked, title, meta, priceText}){
  const id = `${name}_${value}`;
  return `
    <label class="item" for="${id}">
      <div class="ctrl">
        <input class="visuallyHidden" type="radio" name="${name}" id="${id}" value="${value}" ${checked?"checked":""}/>
        <span class="dotBox" aria-hidden="true"></span>
        <div class="text">
          <div class="itemTitle">${title}</div>
          <div class="itemMeta">${meta}</div>
        </div>
        <div class="price">${priceText}</div>
      </div>
    </label>
  `;
}

function renderStep(){
  const s = state.step;
  els.stepBody.innerHTML = "";

  if (s===0){
    els.stepBody.innerHTML = `
      <div class="field">
        <label for="cyl">Quantidade de cilindros (1 a 16)</label>
        <input id="cyl" type="number" min="1" max="16" value="${state.cylinders}" inputmode="numeric" />
        <div class="help">Use as setas para controlar a quantidade.</div>
      </div>
    `;
    const cyl = $("cyl");
    cyl.addEventListener("input", ()=>{
      state.cylinders = clampInt(parseInt(cyl.value||"1",10),1,16);
      cyl.value = String(state.cylinders);
      recalcRemoval(); recalcForged(); recalcInjectors();
      renderPanel();
    });
    recalcRemoval(); renderPanel();
    return;
  }

  if (s===1){
    const price = forgedPrice(state.cylinders);
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Escolha o que forjar</div>
        <div class="list">
          ${itemCheckbox({
            id:"pistao",
            checked: state.forge_pistao,
            title:"Pistão forjado",
            meta:`${moneyBR(price)} (por ${state.cylinders} cilindros)`,
            priceText:`Moral +${MORAL.pistao}`
          })}
          ${itemCheckbox({
            id:"biela",
            checked: state.forge_biela,
            title:"Biela forjada",
            meta:`${moneyBR(price)} (por ${state.cylinders} cilindros)`,
            priceText:`Moral +${MORAL.biela}`
          })}
        </div>
      </div>
    `;
    $("pistao").addEventListener("change",(e)=>{ state.forge_pistao = e.target.checked; recalcForged(); renderPanel(); });
    $("biela").addEventListener("change",(e)=>{ state.forge_biela = e.target.checked; recalcForged(); renderPanel(); });
    recalcForged(); renderPanel();
    return;
  }

  if (s===2){
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Setup do motor</div>
        <div class="segmented" role="group">
          <button class="segBtn ${state.setup==="aspirado" ? "active":""}" type="button" id="btnAsp">Aspirado</button>
          <button class="segBtn ${state.setup==="turbo" ? "active":""}" type="button" id="btnTurbo">Turbo</button>
        </div>
        <div class="help">Turbo adiciona turbina automaticamente (${moneyBR(PRICES.turbina)}).</div>
      </div>
    `;
    $("btnAsp").addEventListener("click", ()=>{
      state.setup = "aspirado";
      state.comp_downpipe = false;
      if (state.intake_choice?.startsWith("plenum")) state.intake_choice = null;
      recalcSetup(); recalcComponents(); recalcIntake(); recalcInjectors();
      renderStep(); renderPanel(); updateNextState();
    });
    $("btnTurbo").addEventListener("click", ()=>{
      state.setup = "turbo";
      if (state.intake_choice?.startsWith("itb")) state.intake_choice = null;
      recalcSetup(); recalcComponents(); recalcIntake(); recalcInjectors();
      renderStep(); renderPanel(); updateNextState();
    });
    recalcSetup(); renderPanel();
    return;
  }

  if (s===3){
    const turboOnly = state.setup === "turbo";
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Câmbio</div>
        <div class="segmented" role="group">
          <button class="segBtn ${state.comp_cambio==="original" ? "active":""}" type="button" id="gOrg">Original</button>
          <button class="segBtn ${state.comp_cambio==="manual" ? "active":""}" type="button" id="gMan">Manual</button>
          <button class="segBtn ${state.comp_cambio==="auto" ? "active":""}" type="button" id="gAuto">Automático</button>
        </div>
        <div class="help">Manual/Automático adiciona item e moral.</div>
      </div>

      <div class="section">
        <div class="sectionTitle">Peças</div>
        <div class="list">
          ${itemCheckbox({
            id:"cab",
            checked: state.comp_cabecote,
            title:"Cabeçote Preparado (Todos)",
            meta: moneyBR(PRICES.cabecote),
            priceText:`Moral +${MORAL.cabecote}`
          })}
          ${itemCheckbox({
            id:"cmd",
            checked: state.comp_comando,
            title:"Comando preparado (Todos)",
            meta: moneyBR(PRICES.comando),
            priceText:`Moral +${MORAL.comando}`
          })}
          ${itemCheckbox({
            id:"ft",
            checked: state.comp_fueltech,
            title:"FuelTech",
            meta: moneyBR(PRICES.fueltech),
            priceText:`Moral +${MORAL.fueltech}`
          })}
          ${itemCheckbox({
            id:"cai",
            checked: state.comp_cai,
            title:"Cold Air Intake",
            meta: moneyBR(PRICES.cai),
            priceText:`Moral +${MORAL.cai}`
          })}
        </div>
      </div>

      <div class="section">
        <div class="sectionTitle">Escape</div>
        <div class="list">
          ${(!turboOnly) ? itemCheckbox({
            id:"escape",
            checked: state.comp_coletor_escape,
            title:"Coletor de escape dimensionado",
            meta: moneyBR(PRICES.coletor_escape),
            priceText:`Moral +${MORAL.coletor_escape}`
          }) : `<div class="help"><strongTurbo</strong></div>`}

          ${itemCheckbox({
            id:"down",
            checked: state.comp_downpipe,
            title:"Downpipe",
            meta: moneyBR(PRICES.downpipe),
            priceText:`Moral +${MORAL.downpipe}`
          }).replace('type="checkbox"', `type="checkbox" ${turboOnly ? "" : "disabled"}`) /* disabled se não for turbo */}
        </div>
        <div class="help">${turboOnly ? "Downpipe disponível no Turbo." : "Downpipe só funciona em carro Turbo."}</div>
      </div>

      <div class="section">
        <div class="sectionTitle">Booster Controller</div>
        <div class="field" style="margin:0">
          <label for="booster" style="display:none">Booster</label>
          <select id="booster">
            <option value="none">Não</option>
            <option value="button">Por botão (Moral 50)</option>
            <option value="gear">Por marcha (Moral 100)</option>
          </select>
        </div>
      </div>
    `;

    // câmbio (segmented)
    const setGear = (v)=>{
      state.comp_cambio = v;
      recalcComponents();
      renderStep();
      renderPanel();
    };
    $("gOrg").addEventListener("click", ()=> setGear("original"));
    $("gMan").addEventListener("click", ()=> setGear("manual"));
    $("gAuto").addEventListener("click", ()=> setGear("auto"));

    // checkboxes
    $("cab").addEventListener("change",(e)=>{ state.comp_cabecote = e.target.checked; recalcComponents(); renderPanel(); });
    $("cmd").addEventListener("change",(e)=>{ state.comp_comando = e.target.checked; recalcComponents(); renderPanel(); });
    $("ft").addEventListener("change",(e)=>{ state.comp_fueltech = e.target.checked; recalcComponents(); renderPanel(); });
    $("cai").addEventListener("change",(e)=>{ state.comp_cai = e.target.checked; recalcComponents(); renderPanel(); });

    if (!turboOnly){
      $("escape").addEventListener("change",(e)=>{ state.comp_coletor_escape = e.target.checked; recalcComponents(); renderPanel(); });
    } else {
      state.comp_coletor_escape = false;
    }

    const downEl = $("down");
    if (turboOnly){
      downEl.disabled = false;
      downEl.addEventListener("change",(e)=>{ state.comp_downpipe = e.target.checked; recalcComponents(); renderPanel(); });
    } else {
      downEl.disabled = true;
      state.comp_downpipe = false;
    }

    $("booster").value = state.comp_booster;
    $("booster").addEventListener("change",(e)=>{ state.comp_booster = e.target.value; recalcComponents(); renderPanel(); });

    recalcComponents();
    renderPanel();
    return;
  }

  if (s===4){
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Radiador</div>
        <div class="segmented" role="group">
          <button class="segBtn ${state.refr_radiador==="original" ? "active":""}" type="button" id="rOrg">Original</button>
          <button class="segBtn ${state.refr_radiador==="1fan" ? "active":""}" type="button" id="r1">Alumínio 1 fan</button>
          <button class="segBtn ${state.refr_radiador==="2fan" ? "active":""}" type="button" id="r2">Alumínio 2 fans</button>
        </div>
        <div class="help">Radiador 1/2 fans soma Moral +${MORAL.radiador}</div>
      </div>

      <div class="section">
        <div class="sectionTitle">Extras</div>
        <div class="list">
          ${itemCheckbox({
            id:"ro",
            checked: state.refr_radiador_oleo,
            title:"Radiador de óleo",
            meta: moneyBR(PRICES.radiador_oleo),
            priceText:`Moral +${MORAL.radiador_oleo}`
          })}
          ${itemCheckbox({
            id:"ic",
            checked: state.refr_intercooler,
            title:"Intercooler",
            meta: moneyBR(PRICES.intercooler),
            priceText:`Moral +${MORAL.intercooler}`
          })}
        </div>
      </div>
    `;

    const setRad=(v)=>{ state.refr_radiador=v; recalcCooling(); renderStep(); renderPanel(); };
    $("rOrg").addEventListener("click",()=> setRad("original"));
    $("r1").addEventListener("click",()=> setRad("1fan"));
    $("r2").addEventListener("click",()=> setRad("2fan"));

    $("ro").addEventListener("change",(e)=>{ state.refr_radiador_oleo = e.target.checked; recalcCooling(); renderPanel(); });
    $("ic").addEventListener("change",(e)=>{ state.refr_intercooler = e.target.checked; recalcCooling(); renderPanel(); });

    recalcCooling(); renderPanel();
    return;
  }

  if (s===5){
    const isTurbo = state.setup === "turbo";
    const qty1 = state.cylinders;
    const qty2 = state.cylinders*2;

    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Coletor de admissão</div>
        <div class="help">${isTurbo ? "Turbo: Plenum" : "Aspirado: ITB"} (1 ou 2 bancadas)</div>
        <div class="list">
          ${isTurbo ? `
            ${itemRadio({name:"adm", value:"plenum_1", checked: state.intake_choice==="plenum_1", title:"Plenum 1 bancada", meta: moneyBR(PRICES.plenum_1), priceText:`Moral +${MORAL.coletores}`})}
            ${itemRadio({name:"adm", value:"plenum_2", checked: state.intake_choice==="plenum_2", title:"Plenum 2 bancadas", meta: moneyBR(PRICES.plenum_2), priceText:`Moral +${MORAL.coletores}`})}
          ` : `
            ${itemRadio({name:"adm", value:"itb_1", checked: state.intake_choice==="itb_1", title:"ITB 1 bancada", meta: moneyBR(PRICES.itb_1), priceText:`Moral +${MORAL.coletores}`})}
            ${itemRadio({name:"adm", value:"itb_2", checked: state.intake_choice==="itb_2", title:"ITB 2 bancadas", meta: moneyBR(PRICES.itb_2), priceText:`Moral +${MORAL.coletores}`})}
          `}
        </div>
        <div class="help" style="margin-top:10px">Bicos: 1 bancada = ${qty1} • 2 bancadas = ${qty2}</div>
      </div>
    `;

    // sanity: limpa se trocar setup
    if (isTurbo && state.intake_choice?.startsWith("itb")) state.intake_choice = null;
    if (!isTurbo && state.intake_choice?.startsWith("plenum")) state.intake_choice = null;

    document.querySelectorAll('input[name="adm"]').forEach((r)=>{
      r.addEventListener("change",(e)=>{
        state.intake_choice = e.target.value;
        recalcIntake(); recalcInjectors();
        renderPanel(); updateNextState();
      });
    });

    recalcIntake(); recalcInjectors();
    renderPanel();
    return;
  }

  if (s===6){
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Modelo da bomba</div>
        <div class="field" style="margin:0">
          <select id="pumpModel">
            <option value="none">Não selecionar</option>
            <option value="gti8">GTI 8 bar — ${moneyBR(PRICES.bomba_gti8)}/cada</option>
            <option value="mcd12">MCD 12 bar — ${moneyBR(PRICES.bomba_mcd12)}/cada</option>
            <option value="full18">GTI Full 18 bar — ${moneyBR(PRICES.bomba_full18)}/cada</option>
          </select>
        </div>
      </div>

      <div class="section">
        <div class="sectionTitle">Quantidade (máx 5)</div>
        <div class="row">
          <button class="iconBtn" id="pMinus" type="button">−</button>
          <input type="number" id="pQty" min="0" max="5" value="${state.pump_qty}" inputmode="numeric" />
          <button class="iconBtn" id="pPlus" type="button">+</button>
        </div>
        <div class="help">Preço unitário × quantidade.</div>
      </div>
    `;

    $("pumpModel").value = state.pump_model;
    $("pumpModel").addEventListener("change",(e)=>{ state.pump_model = e.target.value; recalcPumps(); renderPanel(); });

    const qty = $("pQty");
    const setQty = (v)=>{ state.pump_qty = clampInt(v,0,5); qty.value = String(state.pump_qty); recalcPumps(); renderPanel(); };
    $("pMinus").addEventListener("click",()=> setQty((parseInt(qty.value||"0",10))-1));
    $("pPlus").addEventListener("click",()=> setQty((parseInt(qty.value||"0",10))+1));
    qty.addEventListener("input",()=> setQty(parseInt(qty.value||"0",10)));

    recalcPumps(); renderPanel();
    return;
  }

  if (s===7){
    const qty = injectorQty();
    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Bicos (valor unitário)</div>
        <div class="field" style="margin:0">
          <select id="inj">
            <option value="">Não selecionar</option>
            <option value="42">42 LB/H — ${moneyBR(PRICES.bico_42)}/cada</option>
            <option value="65">65 LB/H — ${moneyBR(PRICES.bico_65)}/cada</option>
            <option value="80">80 LB/H — ${moneyBR(PRICES.bico_80)}/cada</option>
            <option value="120">120 LB/H — ${moneyBR(PRICES.bico_120)}/cada</option>
            <option value="170">170 LB/H — ${moneyBR(PRICES.bico_170)}/cada</option>
          </select>
        </div>
        <div class="help">Quantidade automática: ${qty} (pela admissão).</div>
      </div>
    `;
    $("inj").value = state.injector_lb ? String(state.injector_lb) : "";
    $("inj").addEventListener("change",(e)=>{
      state.injector_lb = e.target.value ? parseInt(e.target.value,10) : null;
      recalcInjectors(); renderPanel();
    });
    recalcInjectors(); renderPanel();
    return;
  }

  if (s===8){
    const lines = [];
    lines.push("ORÇAMENTO");
    lines.push("================================");
    lines.push(`Cilindros: ${state.cylinders}`);
    lines.push(`Setup: ${state.setup ? (state.setup==="turbo"?"Turbo":"Aspirado") : "—"}`);
    lines.push("");
    lines.push("ITENS");
    lines.push("--------------------------------");
    for (const it of items.values()){
      const q = it.qty ? ` (${it.qty})` : "";
      lines.push(`${it.name}${q} — ${moneyBR(it.price)}`);
    }
    lines.push("--------------------------------");
    lines.push(`TOTAL: ${moneyBR(totalAll())}`);
    lines.push(`MORAL NECESSÁRIA: ${moralAll()}`);

    els.stepBody.innerHTML = `
      <div class="section">
        <div class="sectionTitle">Resumo final</div>
        <textarea readonly style="width:100%;min-height:260px;margin-top:6px;padding:12px;border-radius:16px;border:1px solid rgba(255,255,255,.12);background: rgba(255,255,255,.06);color: rgba(255,255,255,.95);outline:none">${lines.join("\n")}</textarea>
        <div class="help">Clique em “Salvar PDF” no topo.</div>
      </div>
    `;
    renderPanel();
    return;
  }
}

els.btnBack.addEventListener("click", ()=> setStep(state.step - 1));
els.btnNext.addEventListener("click", ()=>{
  if (!stepIsValid(state.step)) { updateNextState(); return; }
  if (state.step === steps.length-1) return;
  setStep(state.step + 1);
});

els.btnReset.addEventListener("click", ()=>{
  Object.assign(state, {
    step: 0, cylinders: 4, setup: null,
    forge_pistao:false, forge_biela:false,
    comp_cabecote:false, comp_comando:false, comp_fueltech:false, comp_cambio:"original",
    comp_coletor_escape:false, comp_downpipe:false, comp_cai:false, comp_booster:"none",
    refr_radiador:"original", refr_radiador_oleo:false, refr_intercooler:false,
    intake_choice:null, intake_banks:0,
    pump_model:"none", pump_qty:0,
    injector_lb:null,
  });
  items.clear();
  recalcRemoval(); recalcForged(); recalcSetup(); recalcComponents(); recalcCooling(); recalcIntake(); recalcPumps(); recalcInjectors();
  renderPanel();
  setStep(0);
});

els.btnPrint.addEventListener("click", ()=> window.print());

els.btnCopyMini.addEventListener("click", async ()=>{
  let text = `ORÇAMENTO\nCilindros: ${state.cylinders}\nSetup: ${state.setup ? (state.setup==="turbo"?"Turbo":"Aspirado") : "—"}\n\nITENS:\n`;
  for (const it of items.values()){
    const q = it.qty ? ` (${it.qty})` : "";
    text += `- ${it.name}${q} — ${moneyBR(it.price)}\n`;
  }
  text += `\nTOTAL: ${moneyBR(totalAll())}\nMORAL NECESSÁRIA: ${moralAll()}\n`;
  await navigator.clipboard.writeText(text);
  els.btnCopyMini.textContent = "copiado ✅";
  setTimeout(()=> els.btnCopyMini.textContent = "copiar", 1200);
});

recalcRemoval();
renderPanel();
setStep(0);
