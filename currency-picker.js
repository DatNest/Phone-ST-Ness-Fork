import { getMeta } from './state.js';
import { getBank, convertCurrency } from './bank.js';
import { getCurrencies, currencyInfo, customCurrencyDefinition, currencyConversionFactor } from './currencies.js';
import { openPhoneSheet, closePhoneSheet } from './phone-modal.js';
import { bankIcon } from './bank-icons.js';
import { lang } from './i18n.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const searchKey = value => String(value).toLocaleLowerCase('ru').replace(/ё/g, 'е');
const SEARCH_ALIASES = { JPY:'япония японские иены йены йена йен', CNY:'китай китайские юани юаней', KRW:'корея кореи южная воны вон south korea', KPW:'корея кореи северная воны вон north korea', USD:'сша доллары долларов', EUR:'европа евро', RUB:'россия рубли рублей', GBP:'британия фунты фунтов' };

export function openCurrencyPicker(host, onSave) {
    const from = currencyInfo(getBank().currency);
    let selected=from.code,editing=false,draftCode='';
    const newCode=()=> 'X-'+Date.now().toString(36)+Math.random().toString(36).slice(2,4);
    const shade = openPhoneSheet(host, 'Валюта телефона', `
        <div class="gp-currency-body">
            <label class="gp-currency-search">${bankIcon('Search')}<input type="search" placeholder="Название, код или символ" aria-label="Найти валюту" autocomplete="off" data-currency-search></label>
            <div class="gp-currency-list" aria-label="Валюты" data-currency-list></div>
            <p class="gp-currency-empty" data-currency-empty hidden>Ничего не найдено</p>
            <details class="gp-currency-custom"><summary>Своя валюта</summary>
      <button type="button" class="gp-primary gp-currency-new" data-custom-new>Создать валюту</button>
      <div class="gp-currency-fields" data-custom-fields hidden>
       <label>Название<input maxlength="64" placeholder="Золотые монеты" data-custom="name"></label>
       <label>Символ<input maxlength="12" placeholder="✦" data-custom="symbol"></label>
       <div class="gp-currency-forms">
        <label>1<input maxlength="64" placeholder="монета" data-custom="one"></label>
        <label>2–4<input maxlength="64" placeholder="монеты" data-custom="few"></label>
        <label>5+<input maxlength="64" placeholder="монет" data-custom="many"></label>
       </div>
       <label>Дробные суммы<select data-custom="minor"><option value="0">Нет</option><option value="2">Два знака</option></select></label>
       <label>1 единица ≈<input type="number" min="0" step="any" inputmode="decimal" data-custom="rate"><select data-custom="reference"><option value="RUB">RUB</option><option value="USD">USD</option></select></label>
       <small>Примерный курс для цен в ролевой, не рыночная котировка.</small>
      </div>
     </details>
        </div>
        <form class="gp-currency-footer" data-currency-form>
            <b data-currency-choice></b>
            <label class="gp-currency-convert"><input type="checkbox" data-currency-convert> Пересчитать суммы по курсу</label>
            <label class="gp-currency-rate" data-currency-rate-row hidden><span data-currency-rate-label></span><input type="number" inputmode="decimal" min="0" step="any" placeholder="Курс" data-currency-rate></label>
            <p data-currency-hint>Числа останутся прежними. Для пересчёта укажи свой курс.</p>
            <p class="gp-currency-error" role="alert" data-currency-error hidden></p>
            <button type="submit" class="gp-primary">Применить</button>
        </form>`, host.dataset.phoneView||'bank');
    shade.classList.add('gp-currency-shade');
    shade.querySelector('[data-sheet-close]').innerHTML = bankIcon('X');
    const list = shade.querySelector('[data-currency-list]');
    const rows = [];
    let specialHeading;
    for (const item of getCurrencies()) {
        if (item.special && !specialHeading) {
            specialHeading = document.createElement('div');
            specialHeading.className = 'gp-currency-group'; specialHeading.textContent = 'Металлы и расчётные единицы';
            list.append(specialHeading);
        }
        const row = document.createElement('button');
        row.type = 'button'; row.className = 'gp-currency-row';
        row.dataset.code = item.code;
        row.innerHTML = `<span class="gp-currency-symbol">${esc(item.symbol)}</span><span><b>${esc(item.name)}</b><small>${esc(item.code)}</small></span>${bankIcon('Check')}`;
        const search = searchKey(`${item.code} ${item.name} ${item.englishName} ${item.symbol} ${SEARCH_ALIASES[item.code] || ''}`);
        rows.push({ row, search, special:item.special }); list.append(row);
    }
    const customPanel=shade.querySelector('.gp-currency-custom');
    const customFields=shade.querySelector('[data-custom-fields]');
    const customInputs=Object.fromEntries([...customFields.querySelectorAll('[data-custom]')].map(el=>[el.dataset.custom,el]));
    function readCustom(){return customCurrencyDefinition({code:draftCode,...Object.fromEntries(Object.entries(customInputs).map(([k,el])=>[k,el.value]))});}
    function editCustom(info=null){
      editing=true;draftCode=info?.code||newCode();selected=draftCode;
      const values={name:info?.name||'',symbol:info?.symbol||'',one:info?.forms?.[0]||'',few:info?.forms?.[1]||'',many:info?.forms?.[2]||'',minor:info?.minor??0,rate:info?.rate??'',reference:info?.reference||(lang()==='en'?'USD':'RUB')};
      for(const [key,el] of Object.entries(customInputs))el.value=values[key];
      customPanel.open=true;customFields.hidden=false;rate.value='';selection();
    }
    const convert = shade.querySelector('[data-currency-convert]');
    const rate = shade.querySelector('[data-currency-rate]');
    const error = shade.querySelector('[data-currency-error]');
    function selection() {
        error.hidden = true;
        let info=currencyInfo(selected);
        if(editing){try{info=readCustom();}catch{info={code:selected,name:customInputs.name.value||'Своя валюта',symbol:customInputs.symbol.value||''};}}
        shade.querySelector('[data-currency-choice]').textContent = `${info.symbol} · ${info.name}`;
        shade.querySelector('[data-currency-rate-label]').textContent = `1 ${from.symbol} = … ${info.symbol || info.name}`;
        const changing = selected !== from.code;
        convert.disabled = !changing;
        shade.querySelector('[data-currency-rate-row]').hidden = !changing || !convert.checked;
        rate.required=changing&&convert.checked;
        if(changing&&convert.checked&&!rate.value){const suggested=currencyConversionFactor(from,info);if(suggested>0)rate.value=String(Number(suggested.toPrecision(10)));}
        shade.querySelector('[data-currency-hint]').textContent = changing && convert.checked
            ? 'Пересчитаются баланс, операции, долги, цены и доходы приложений.'
            : 'Числа останутся прежними. Для пересчёта укажи свой курс.';
        for (const { row } of rows) row.setAttribute('aria-pressed', String(row.dataset.code === selected));
    }
    list.onclick = event => {
        const row = event.target.closest('[data-code]'); if (!row) return;
        const info=currencyInfo(row.dataset.code);
        if(info.custom){editCustom(info);return;}
        editing=false;customFields.hidden=true;customPanel.open=false;selected=info.code;rate.value='';selection();
    };
    shade.querySelector('[data-custom-new]').onclick=()=>editCustom();
    customFields.oninput=()=>{rate.value='';selection();};
    convert.onchange = selection;
    shade.querySelector('[data-currency-search]').oninput = event => {
        const query = searchKey(event.target.value.trim()); let count = 0, specials = 0;
        for (const item of rows) {
            item.row.hidden = !!query && !item.search.includes(query);
            if (!item.row.hidden) { count++; if (item.special) specials++; }
        }
        if (specialHeading) specialHeading.hidden = !specials;
        shade.querySelector('[data-currency-empty]').hidden = count > 0;
    };
    shade.querySelector('[data-currency-form]').onsubmit = event => {
        event.preventDefault();
        if (shade.ownerRoot !== getMeta()) { closePhoneSheet(shade); return; }
        const factor = convert.checked && !convert.disabled ? Number(rate.value) : null;
        if (factor !== null && (!Number.isFinite(factor) || factor <= 0)) {
            error.textContent = 'Укажи курс больше нуля'; error.hidden = false; rate.focus(); return;
        }
        let custom=null;
        if(editing){try{const info=readCustom();custom={...info,one:info.forms[0],few:info.forms[1],many:info.forms[2]};}catch{error.textContent='Заполни название, символ, три формы и положительный курс.';error.hidden=false;return;}}
        let result;
        try { result = convertCurrency(selected, { factor, custom }); } catch {
            error.textContent = 'Этот курс даёт слишком большую сумму. Уменьши его.'; error.hidden = false;
            return;
        }
        closePhoneSheet(shade); onSave?.(result);
    };
    if(from.custom)editCustom(from);else selection();
}
