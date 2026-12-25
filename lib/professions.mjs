// Professions and languages for LeadReplyRadar.
//
// Each profession adds lead words (what a real customer of that trade writes),
// lead sites (portals whose emails are always leads) and work tools (emails
// that are business, not leads). Realtor keeps its own detailed scoring in
// realtor-score.mjs; every other profession uses these packs.
//
// Words cover English and Spanish, plus the common customer phrases in French,
// Portuguese, Chinese and Korean for quotes, appointments and hiring.

const CONTRACTOR_SITES = ['angi.com', 'angieslist.com', 'homeadvisor.com', 'thumbtack.com', 'yelp.com', 'porch.com', 'networx.com', 'houzz.com', 'bark.com', 'nextdoor.com'];
const BEAUTY_SITES = ['booksy.com', 'vagaro.com', 'styleseat.com', 'fresha.com', 'schedulicity.com', 'glossgenius.com'];
const HEALTH_SITES = ['zocdoc.com', 'healthgrades.com'];

// key: [label, group, lead-word regex, lead sites, work tools]
export const PROFESSIONS = {
  realtor: ['Realtor', 'Property', null, ['zillow.com', 'realtor.com', 'redfin.com', 'homes.com', 'trulia.com', 'opcity.com', 'homelight.com'], ['docusign.net', 'docusign.com', 'dotloop.com', 'skyslope.com', 'authentisign.com']],
  property_manager: ['Property manager', 'Property', /\b(rent|lease|apartment|unit|tenant|maintenance request|rental application)\b|renta|alquiler|apartamento|inquilino/, ['apartments.com', 'zumper.com', 'rent.com', 'zillow.com'], ['appfolio.com', 'buildium.com']],
  plumber: ['Plumber', 'Home services', /\b(leak(ing)?|clog(ged)?|drain|water heater|toilet|pipes?|sewer|faucet)\b|fuga|tuber[ií]a|calentador|drenaje|inodoro/, CONTRACTOR_SITES, []],
  hvac: ['Heating and air (HVAC)', 'Home services', /\b(a\/c|ac unit|air condition\w*|furnace|heat pump|hvac|thermostat|no heat|not cooling)\b|aire acondicionado|calefacci[oó]n/, CONTRACTOR_SITES, []],
  electrician: ['Electrician', 'Home services', /\b(outlets?|breaker|panel|wiring|electric(al|ian)|light fixtures?|ev charger)\b|el[eé]ctric/, CONTRACTOR_SITES, []],
  roofer: ['Roofer', 'Home services', /\b(roof(ing)?|shingles?|gutters?|ceiling leak|hail damage)\b|techo|goteras?/, CONTRACTOR_SITES, []],
  contractor: ['Contractor or handyman', 'Home services', /\b(remodel\w*|renovat\w+|addition|kitchen|bathroom|repair|fix|install\w*|drywall|flooring|deck|fence)\b|remodel|reparar|instalar|piso|cerca/, CONTRACTOR_SITES, []],
  cleaning: ['Cleaning service', 'Home services', /\b(clean(ing|ers?)?|maid|deep clean|move[- ]out)\b|limpieza|limpiar/, CONTRACTOR_SITES, []],
  landscaping: ['Landscaping and lawn care', 'Home services', /\b(lawn|yard|mow(ing)?|landscap\w+|trees?|sod|sprinklers?)\b|jard[ií]n|c[eé]sped|pasto|[aá]rboles/, CONTRACTOR_SITES, []],
  pest: ['Pest control', 'Home services', /\b(pests?|roach(es)?|termites?|ants|rodents?|mice|rats?|bed ?bugs?)\b|plagas?|cucarachas|termitas|ratones/, CONTRACTOR_SITES, []],
  movers: ['Moving company', 'Home services', /\b(mov(e|ing)|movers|relocat\w+)\b|mudanza/, CONTRACTOR_SITES, []],
  auto_repair: ['Auto repair', 'Auto', /\b(car|truck|engine|brakes?|oil change|transmission|check engine|tires?)\b|carro|coche|motor|frenos|llantas/, ['yelp.com', 'repairpal.com'], []],
  salon: ['Salon, barber or nails', 'Beauty', /\b(haircut|hair|color|highlights|braids|fade|nails?|manicure|pedicure|lashes|brows|wax)\b|corte|u[ñn]as|cejas|pesta[ñn]as|tinte/, BEAUTY_SITES, []],
  spa: ['Spa or massage', 'Beauty', /\b(massage|facial|spa|body wrap)\b|masaje|facial/, BEAUTY_SITES, []],
  dentist: ['Dentist', 'Health', /\b(teeth|tooth|toothache|dentist|cavity|crown|braces|invisalign|dental)\b|dientes|muela|dentista/, HEALTH_SITES, []],
  medical: ['Medical office', 'Health', /\b(doctor|new patient|check-?up|physical|prescription refill|referral)\b|m[eé]dico|paciente nuevo|receta/, HEALTH_SITES, []],
  chiropractor: ['Chiropractor', 'Health', /\b(back pain|neck pain|adjustment|chiropract\w+|sciatica)\b|dolor de espalda/, HEALTH_SITES, []],
  therapist: ['Counselor or therapist', 'Health', /\b(therapy|therapist|counsel(ing|or)|session)\b|terapia|consejer/, ['psychologytoday.com', ...HEALTH_SITES], []],
  vet: ['Veterinarian', 'Health', /\b(dog|cat|puppy|kitten|pet|vaccin\w+|spay|neuter)\b|perro|gato|mascota|vacuna/, ['yelp.com'], []],
  nursing: ['Nursing and home care', 'Health', /\b(home health|caregiver|nurse|nursing home|assisted living|memory care|respite|elder care|cna|lpn|rn)\b|enfermer[ao]|cuidador[ao]?|asilo|cuidado de ancianos/, ['care.com', 'caring.com', 'aplaceformom.com', 'incrediblehealth.com'], []],
  lawyer: ['Law office', 'Legal and money', /\b(lawyer|attorney|legal|lawsuit|my case|accident|injur(y|ed)|divorce|custody|dui|dwi|arrested|will|estate|immigration|eviction|contract)\b|abogad[oa]|demanda|accidente|divorcio|custodia|inmigraci[oó]n|desalojo/, ['avvo.com', 'justia.com', 'lawyers.com', 'martindale.com', 'findlaw.com', 'nolo.com'], ['clio.com', 'mycase.com', 'docusign.net', 'docusign.com']],
  insurance: ['Insurance agent', 'Legal and money', /\b(insurance|policy|coverage|premium|claim)\b|seguro|p[oó]liza|cobertura/, ['everquote.com', 'smartfinancial.com', 'mediaalpha.com'], []],
  tax: ['Tax preparer or accountant', 'Legal and money', /\b(tax(es)?|tax return|irs|bookkeeping|payroll|1099|w-?2|audit)\b|impuestos|declaraci[oó]n|contador/, ['thumbtack.com', 'bark.com'], []],
  restaurant: ['Restaurant or catering', 'Food', /\b(reservation|table for|party of|cater(ing)?|event|cake|order)\b|reservaci[oó]n|mesa para|pastel|banquete|pedido/, ['opentable.com', 'resy.com', 'ezcater.com'], []],
  fitness: ['Personal trainer or gym', 'Health', /\b(personal train(er|ing)|membership|gym|lose weight|classes)\b|entrenador|gimnasio|membres[ií]a/, ['classpass.com'], []],
  church: ['Church or ministry', 'Community', /\b(service times|prayer|baptism|wedding|visit|ministry)\b|oraci[oó]n|bautizo|misa/, [], []],
  daycare: ['Daycare or child care', 'Community', /\b(daycare|child ?care|enroll(ment)?|tuition|toddler|infant|openings?)\b|guarder[ií]a|cuidado de ni[ñn]os|inscripci[oó]n/, ['care.com', 'winnie.com'], []],
  photographer: ['Photographer or events', 'Other', /\b(photo(shoot|grapher|s)?|wedding|portraits?|headshots?|venue|quincea[ñn]era|party)\b|fotograf|boda|fiesta/, ['theknot.com', 'weddingwire.com', 'thumbtack.com'], []],
  tutoring: ['Tutoring or lessons', 'Other', /\b(tutor(ing)?|homework|sat|act|math|reading|lessons?)\b|tutor[ií]a|clases/, ['wyzant.com', 'care.com'], []],
  other: ['Other business', 'Other', /\b(services?|help|order|product)\b|servicio|ayuda/, ['yelp.com'], []],
};

export const PROFESSION_GROUPS = ['Property', 'Home services', 'Auto', 'Beauty', 'Health', 'Legal and money', 'Food', 'Community', 'Other'];

export const LANGUAGES = { en: 'English', es: 'Español (Spanish)', fr: 'Français (French)', pt: 'Português (Portuguese)', zh: '中文 (Chinese)', ko: '한국어 (Korean)' };
export const LANGUAGE_NAMES = { en: 'English', es: 'Spanish', fr: 'French', pt: 'Portuguese', zh: 'Chinese', ko: 'Korean' };

// What any customer writes, whatever the trade: asking for a price, a time or help.
export const GENERIC_SIGNALS = [
  { tag: 'quote', w: 25, re: /\b(quote|estimate|bid|pricing|how much (do|does|would|will|is|for|to))\b|cotizaci[oó]n|presupuesto|cu[aá]nto (cuesta|cobra|sale|cobran)|devis|combien|or[cç]amento|quanto custa|报价|多少钱|견적|얼마/ },
  { tag: 'appointment', w: 20, re: /\b(appointment|book(ing)?|schedule|reserv(e|ation)|consultation|availability|available|come out|come by)\b|\bcita\b|reservar|agendar|consulta|disponib|rendez-vous|marcar|预约|예약/ },
  { tag: 'hire', w: 20, re: /\b(need (a|an|some|someone|help|you)|looking for (a|an|someone)|hire|interested in your|do you (do|offer|fix|have))\b|necesito|busco|contratar|me interesa|ofrecen|j'ai besoin|preciso|需要|필요/ },
];
export const PHONE_RE = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
export const SCHEDULING_ANY = /\b(this|next)\s+(weekend|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today)\b|\b(at|around)\s+\d{1,2}(:\d{2})?\s*(am|pm)\b|\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|ma[ñn]ana|hoy|esta semana)\b/;
export const PRICE_RE = /\$\s?\d[\d,]*(\.\d+)?\s*(k|m)?\b|\bbudget\b|presupuesto de/;

// A best guess at the email's language from its words and letters.
export function detectLanguage(text) {
  const t = String(text || '').toLowerCase();
  if (/[\uac00-\ud7af]/.test(t)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(t)) return 'zh';
  const count = (words) => words.reduce((n, w) => n + (new RegExp('(^|[^a-zà-ÿ])' + w + '([^a-zà-ÿ]|$)').test(t) ? 1 : 0), 0);
  const es = count(['hola', 'gracias', 'necesito', 'quiero', 'para', 'por favor', 'cuánto', 'cuanto', 'buenos', 'buenas', 'usted', 'casa', 'mañana', 'puede', 'tengo', 'una', 'estoy', 'muy', 'pero', 'cita', 'saludos']);
  const pt = count(['olá', 'obrigado', 'obrigada', 'preciso', 'você', 'quero', 'não', 'bom dia', 'boa tarde', 'quanto', 'estou', 'muito', 'uma']);
  const fr = count(['bonjour', 'merci', 'je', 'vous', 'besoin', 'combien', "j'ai", 'pour', 'avec', 'est-ce', 'mon', 'votre']);
  const en = count(['the', 'and', 'you', 'please', 'thanks', 'need', 'my', 'would', 'have', 'can', 'for', 'is']);
  const best = [['es', es], ['pt', pt], ['fr', fr]].sort((a, b) => b[1] - a[1])[0];
  return best[1] >= 2 && best[1] > en ? best[0] : 'en';
}

// Lead sites and work tools to set up for a new account with these professions.
export function defaultDomainsFor(professions) {
  const keys = (professions || []).filter((p) => PROFESSIONS[p]);
  const portal = new Set();
  const transaction = new Set();
  for (const k of keys.length ? keys : ['realtor']) {
    PROFESSIONS[k][3].forEach((d) => portal.add(d));
    PROFESSIONS[k][4].forEach((d) => transaction.add(d));
  }
  return { portal: [...portal], transaction: [...transaction] };
}

export function cleanProfessions(list) {
  const out = [...new Set((list || []).map(String))].filter((p) => PROFESSIONS[p]).slice(0, 10);
  return out.length ? out : ['realtor'];
}

export function cleanLanguages(list) {
  const out = Object.keys(LANGUAGES).filter((l) => (list || []).includes(l));
  return out.length ? out : ['en'];
}
