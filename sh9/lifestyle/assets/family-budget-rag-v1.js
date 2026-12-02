(function(g){'use strict';
function parseNum(v){
  if(v===null||v===undefined||v==="") return 0;
  const cleaned = String(v).replace(/[\s\u00A0]/g, "").replace(/,/g, ".").replace(/[^0-9.\-]/g, "");
  const n = Number(cleaned);
  return Number.isNaN(n) ? 0 : n;
}

const EXPENSE_CATEGORIES_DEFAULT = {
  "Lakhatás": ["Lakás fizetnivaló"],
  "Élelmiszer": ["Tesco", "Auchan", "Lidl", "Spar", "Aldi", "Kifli", "Étterem"],
  "Egészség": ["Gyógyszer / supplement"],
  "Kisállat": ["Corky"],
  "Streaming / előfizetés": ["Netflix", "SkyShowtime", "HBO", "Amazon Prime Video", "Youtube", "Spotify"],
  "AI / app előfizetés": ["ChatGPT Pro"],
  "App előfizetés": ["Life 360 Pro"],
  "Telekom": ["Telekom összevont számla"],
  "Ruházat": ["Ruházat"],
  "Szépség / fodrász": ["Fodrász"],
  "Egyéb": ["Egyéb kiadás"]
};
const EXPENSE_CATEGORY_BUDGETS_DEFAULT = {
  "Lakhatás": 460000,
  "Élelmiszer": 110000,
  "Egészség": 50000,
  "Kisállat": 6000,
  "Streaming / előfizetés": 12000,
  "AI / app előfizetés": 9000,
  "App előfizetés": 3000,
  "Telekom": 31000,
  "Ruházat": 20000,
  "Szépség / fodrász": 25000,
  "Egyéb": 14000
};

function normalizedCategoryConfig(raw){
  const values = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : EXPENSE_CATEGORIES_DEFAULT;
  const out = Object.create(null);
  Object.entries(values).forEach(([name, list]) => {
    const key = String(name).trim();
    if(!key || key.length>64 || ['__proto__','constructor','prototype'].includes(key)) return;
    const names = Array.isArray(list) ? [...new Set(list.map(x=>String(x).trim()).filter(x=>x.length>0 && x.length<=64))] : [];
    out[key] = names.length ? names : ['Általános'];
  });
  if(!Object.keys(out).length) return normalizedCategoryConfig(EXPENSE_CATEGORIES_DEFAULT);
  return out;
}
function normalizedCategoryBudgets(raw, categories){
  const result = Object.create(null);
  Object.keys(categories).forEach(cat=>{
    const value = raw && Object.prototype.hasOwnProperty.call(raw,cat) ? raw[cat] : EXPENSE_CATEGORY_BUDGETS_DEFAULT[cat];
    const amount = Number(value);
    result[cat] = Number.isFinite(amount) && amount>=0 ? Math.round(amount) : 0;
  });
  return result;
}

function linkedBudgetRows(monthKey,manual,housing,receipts){
  let rows=manual.slice(), conflict=false;
  const paid=parseNum(housing?.paid);
  if(paid>0){
    rows=rows.filter(e=>!(e.category==='Lakhatás'&&e.subcategory==='Lakás fizetnivaló'));
    rows.push({id:'housing:'+monthKey,month:monthKey,date:housing.paidDate||'',category:'Lakhatás',subcategory:'Lakás fizetnivaló',amount:paid,name:'Rögzített lakásbefizetés',payment:'',linked:true});
  }
  const seen=new Set(),verified=[];
  for(const p of receipts){
    if(!p||typeof p.id!=='string'||!p.id||seen.has(p.id)||!/^\d{4}-\d{2}-\d{2}$/.test(p.paidDate||'')||p.paidDate.slice(0,7)!==monthKey||typeof p.amount!=='number'||!Number.isFinite(p.amount)||p.amount<=0)continue;
    seen.add(p.id);
    verified.push({id:'telekom:'+p.id,month:monthKey,date:p.paidDate,category:'Telekom',subcategory:'Telekom összevont számla',amount:p.amount,name:'Igazolt Telekom-befizetés',payment:'',linked:true});
  }
  if(verified.length){
    const old=rows.filter(e=>e.category==='Telekom');
    const sum=a=>a.reduce((s,e)=>s+parseNum(e.amount),0);
    const unmatched=verified.slice();
    const matched=old.every(e=>{const i=unmatched.findIndex(p=>p.amount===parseNum(e.amount));if(i<0)return false;unmatched.splice(i,1);return true});
    if(!old.length||matched||sum(old)===sum(verified)){
      rows=rows.filter(e=>e.category!=='Telekom').concat(verified);
    }else{
      // Ambiguous legacy overlap: preserve manual figures until reconciled, never double-count.
      conflict=true;
    }
  }
  return {rows,conflict};
}

function limit(budgets){return Object.values(budgets).reduce((s,v)=>s+Math.max(0,parseNum(v)),0)}
function rag(spent,planned){if(!Number.isFinite(spent)||!Number.isFinite(planned))return 'neutral';return spent>planned?'red':spent===planned?'amber':'green'}
function fromData(data,month,receipts){if(!Array.isArray(data?.months)||!Array.isArray(data?.expenses))return null;const budgets=normalizedCategoryBudgets(data.expenseCategoryBudgets,normalizedCategoryConfig(data.expenseCategories));const rows=linkedBudgetRows(month,data.expenses.filter(e=>e.month===month),data.months.find(m=>m.key===month),receipts);const spent=rows.rows.reduce((s,e)=>s+parseNum(e.amount),0),planned=limit(budgets);return {spent,planned,state:rag(spent,planned),conflict:rows.conflict};}
g.SHOFamilyBudgetRag=Object.freeze({linkedBudgetRows,limit,rag,fromData});
})(window);
