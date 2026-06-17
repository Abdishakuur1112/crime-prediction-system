const { pool } = require('../config/database');
const axios = require('axios');

// ===========================================================
// AI keyword severity prediction (Somali + English, tunable)
// Longest matched phrase wins; ties go to the higher severity.
// ===========================================================
const SEVERITY_KEYWORDS = {
  CRITICAL: [
    "dhimasho",
    "qof dhintay",
    "dil",
    "dilay",
    "la dilay",
    "toogasho",
    "rasaas",
    "qori",
    "hub",
    "hub culus",
    "bistoolad",
    "ak47",
    "qori dheer",
    "qarax",
    "bam",
    "walxaha qarxa",
    "miino",
    "argagixiso",
    "argagixisanimo",
    "weerar argagixiso",
    "afduub",
    "la afduubay",
    "hayste",
    "madaxfurasho",
    "kufsi",
    "kufsaday",
    "kufsi wadareed",
    "dhiig badan",
    "gubid dad ku jiraan",
    "ismiidaamin",
    "qarax ismiidaamin",
    "rasaas socota",
    "weerar hubaysan",
    "dil wadareed",
    "xasuuq",
    "la gowracay",
    "mindi lagu dilay",
    "la toogtay",
    "dhaawac halis ah",
    "qarax gaari",
    "gaari walxaha qarxa laga buuxiyey",
    "hoobiye",
    "madaafiic",
    "xabad joogto ah",
    "laysu soo dhiibay",
    "jirdil keenay dhimasho",
    "jidgooyo dil xigto",
    "xukun dil ah",
    "weerar kiimiko",
    "sun dilaaga ah",
    "weerar lagu hoobtay",
    "gumaad",
    "dhiigbax u dhintay",
    "la qorqoray",
    "sumayn dadweyne",
    "isku day dil",
    "gaadmo dilaa ah",
    "qoor-goynta",
    "madax-goyn",
    "qarax miino dhulka ah",
    "duqayn",
    "duqayn cirka ah",
    "gantaal",
    "weerar naf-hurnimo",
    "masiibo dad-samee ah",
    "ciqaab dhimasho",
    "gawrac",
    "qof la gubay",
    "xabad madaxa kaga dhacday",
    "dhagar",
    "shirqool dil",
    "gacan ku dhiigle",
    "dhiig ku daatay",
    "guri dad lagu gubay",
    "qof la qabtay oo la dilay",
    "murder",
    "homicide",
    "killed",
    "death",
    "dead",
    "fatal",
    "fatality",
    "shooting",
    "shot",
    "gun",
    "firearm",
    "rifle",
    "pistol",
    "weapon",
    "armed attack",
    "bomb",
    "bombing",
    "explosion",
    "explosive",
    "terrorist",
    "terrorism",
    "kidnap",
    "kidnapped",
    "hostage",
    "ransom",
    "rape",
    "sexual assault",
    "suicide bombing",
    "suicide attack",
    "massacre",
    "mass killing",
    "active shooter",
    "bloodshed",
    "deadly attack",
    "severe injury",
    "critical injury",
    "mortar attack",
    "shelling",
    "assassination",
    "attempted murder",
    "chemical attack",
    "biological weapon",
    "mass casualty",
    "execution",
    "beheading",
    "decapitation",
    "air strike",
    "missile strike",
    "improvised explosive device",
    "ied",
    "car bomb",
    "vbied",
    "suicide vest",
    "mass poisoning",
    "lethal force",
    "torture resulting in death",
    "sniper fire",
    "fatal shooting",
    "armed ambush",
    "slaughter",
    "genocide",
    "capital punishment",
    "body count",
    "gun violence",
    "war crime",
    "crossfire death",
    "fatal stabbing",
    "hostage crisis",
    "human trafficking",
    "lethal injection",
    "cold-blooded murder",
    "lynching",
    "drive-by shooting",
    "bomb threat",
    "mass graves",
    "dhintay",
    "dhimatay",
    "meyd",
    "mayd",
    "maydka",
    "meydka",
    "geeri",
    "togasho",
    "la togtay",
    "corpse",
    "dead body",
    "body found",
  ],
  HIGH: [
    "dhaawac",
    "dhaawacan",
    "dagaal",
    "rabshad",
    "weerar",
    "gacan ka hadal",
    "garaacis",
    "mindi",
    "mindi ku dhaawacay",
    "dab",
    "gubasho",
    "dhac",
    "boob",
    "burcad",
    "burcad hubaysan",
    "tuugo hubaysan",
    "jidgooyo",
    "jidgooyo hubaysan",
    "handadaad",
    "hanjabaad hubaysan",
    "qafaal",
    "isku dhac",
    "kooxo dagaalamaya",
    "rabshad dadweyne",
    "askari la weeraray",
    "booliis la weeraray",
    "gaari la dhacay",
    "ganacsi la dhacay",
    "jid-gooyo gaari",
    "xarig sharci darro ah",
    "afduub gaari",
    "dhac qofeed",
    "ka dhex dagaallanka magaalada",
    "sunta dadka kaaga ilmaysiisa",
    "rasaas digniin ah",
    "dharbaaxo",
    "hanti gubid",
    "weerar kooxeed",
    "guri la weeraray",
    "dil dhowaan baaqday",
    "sunrayn dhar",
    "jirdil",
    "kufsi isku day ah",
    "barakac khasab ah",
    "dad la kaxaystay",
    "qasid nabadgalyo",
    "rasaas habow ah",
    "iska horimaad",
    "laysu aayay hub",
    "koox hubaysan",
    "jid-gooyo wadada weyn",
    "xabbad dhacaysa",
    "dhabar-jabin",
    "weerar habeenimo",
    "gaadmo",
    "xarun la qabsaday",
    "ciidan isku dhacay",
    "maleeshiyo",
    "fal dambiyeed culus",
    "guri la gubay",
    "xabad wadnaha agteeda ah",
    "is-rasaasayn",
    "gacan u qaadid",
    "weerar aargudasho ah",
    "qof la qafaashay",
    "injury",
    "injured",
    "attack",
    "assault",
    "fight",
    "violence",
    "violent",
    "stab",
    "stabbing",
    "knife",
    "robbery",
    "armed robbery",
    "gang",
    "gang violence",
    "arson",
    "fire incident",
    "riot",
    "clash",
    "disturbance",
    "armed threat",
    "confrontation",
    "carjacking",
    "mugging",
    "public disorder",
    "mob attack",
    "police attack",
    "physical assault",
    "severe beating",
    "physical fight",
    "warning shots",
    "tear gas",
    "illegal detention",
    "stray bullet",
    "fire outbreak",
    "armed group",
    "militia",
    "armed confrontation",
    "property arson",
    "gunfight",
    "shootout",
    "retaliation attack",
    "nighttime ambush",
    "forced displacement",
    "compound breach",
    "facility overrun",
    "physical threat",
    "battery",
    "domestic violence",
    "attempted rape",
    "abduction attempt",
    "civil unrest",
    "violent protest",
    "stone throwing",
    "baton charge",
    "heavy bleeding",
    "bone fracture",
    "hostage situation",
    "unlawful arrest",
    "workplace violence",
    "hate crime",
  ],
  MEDIUM: [
    "tuugo",
    "xatooyo",
    "wax la xaday",
    "jeebsiib",
    "jebin guri",
    "jabsi",
    "khiyaano",
    "musuq",
    "laaluush",
    "daroogo",
    "mukhaadaraad",
    "tahriib",
    "hanjabaad",
    "dhibaateyn",
    "aflagaado",
    "burburin hanti",
    "lacag been abuur ah",
    "dukumenti been abuur ah",
    "internet khiyaano",
    "been abuur",
    "hanti la dhaawacay",
    "tuhun khiyaano",
    "qalab la dhacay",
    "xatooyo xogeed",
    "jabsasho khadka ah",
    "koox tuugo ah",
    "xatooyo baabuur",
    "xatooyo xoolo",
    "been-sheegid",
    "eedayn been ah",
    "dhiirigelin dambi",
    "badeeco sharci darro ah",
    "ganacsi qarsoodi ah",
    "canshuur baxsi",
    "been abuurid saxiix",
    "dullaalnimo sharci darro ah",
    "qaadasho hanti dad kale",
    "xatooyo dukumenti",
    "khamaar sharci darro ah",
    "iibin hub sharci darro ah",
    "tahriibin hanti",
    "dhuumasho dambiile",
    "beero daroogo",
    "suuq madow",
    "dhiig-miirad",
    "hanjabaad khadka ah",
    "caddaalad-darro",
    "xog khaldan faafin",
    "wax isdabarayn",
    "boob hanti qaran",
    "been abuur baasaboora madow",
    "mukhalas",
    "been abuur lacag",
    "xatooyo qalab xafiis",
    "wax xaday dukaanka",
    "qof iska dhigaya qof kale",
    "jabsasho kombiyutar",
    "xatooyo kaararka bangiga",
    "eedayn musuqmaasuq",
    "hanti-baxsi",
    "xatooyo telefoon gacanta",
    "iibinta dawooyin dhacay",
    "dulaal khaldan",
    "qarin dambi",
    "iska-yeelyeel",
    "theft",
    "stealing",
    "stolen",
    "burglary",
    "fraud",
    "scam",
    "bribery",
    "corruption",
    "drugs",
    "narcotics",
    "smuggling",
    "threat",
    "harassment",
    "vandalism",
    "forgery",
    "counterfeit",
    "phishing",
    "cybercrime",
    "identity theft",
    "property damage",
    "trespassing",
    "suspicious transaction",
    "data breach",
    "hacking",
    "shoplifting",
    "pickpocketing",
    "car theft",
    "livestock theft",
    "money laundering",
    "tax evasion",
    "illegal trade",
    "black market",
    "contraband",
    "extortion",
    "embezzlement",
    "impersonation",
    "intellectual property theft",
    "copyright infringement",
    "online harassment",
    "cyber stalking",
    "credit card fraud",
    "check fraud",
    "counterfeit currency",
    "fake documentation",
    "signature forgery",
    "insider trading",
    "illegal gambling",
    "drug trafficking",
    "expired medicine sales",
    "witness tampering",
    "obstruction of justice",
    "illegal logging",
    "poaching",
    "human smuggling",
    "false accusation",
    "defamation",
    "slander",
    "libel",
    "data theft",
    "hardware theft",
  ],
  LOW: [
    "lumis",
    "waayay",
    "buuq",
    "qaylo",
    "muran",
    "muran deris",
    "cabasho",
    "baabuur si khaldan u dhigan",
    "nadaafad xumo",
    "qashin qub",
    "dad isku afgaran waayay",
    "shaki",
    "qof aan la aqoon",
    "xoolo lumay",
    "taleefan lumay",
    "dukumenti lumay",
    "buuq habeenkii",
    "is afgaranwaa",
    "gaari istaagay",
    "cabasho ganacsi",
    "qalab lumay",
    "furayaal lumay",
    "baasaboor lumay",
    "boorsada lacagta oo luntay",
    "xayawaan lumay",
    "xayawaan baacsanaya dadka",
    "xayawaan dhintay",
    "waddo xirmo",
    "dhiigbax yar",
    "ku turunturoshid",
    "ku dhacis gaari",
    "xariijin baabuur",
    "muraayad baabuur dilaacday",
    "koronto la'aan gaar ah",
    "biyo la'aan xafiiska",
    "daahid shaqo",
    "maqnaansho amar la'aan ah",
    "qof hurda goobta shaqada",
    "kaamiro xumaatay",
    "internet gaabsi ah",
    "qalab xafiis oo xumaaday",
    "albaab furan",
    "daaqad furan habeenkii",
    "qashin meel khaldan lagu tuuray",
    "calaamad wado oo jabtay",
    "nalka jidka oo damay",
    "eey ciyaya habeenkii",
    "qaylo dhalinyaro",
    "isku-buuq goobta shaqada",
    "khilaaf maamul",
    "qof lumay",
    "kaar aqoonsi lumay",
    "shandad lumay",
    "cabasho macaamiil",
    "gaari caadi u xumaaday",
    "lost",
    "missing item",
    "complaint",
    "dispute",
    "argument",
    "noise",
    "nuisance",
    "suspicious",
    "unknown person",
    "littering",
    "loitering",
    "parking violation",
    "lost phone",
    "lost document",
    "neighborhood dispute",
    "abandoned vehicle",
    "minor complaint",
    "public complaint",
    "lost keys",
    "lost passport",
    "lost wallet",
    "lost pet",
    "stray animal",
    "dead animal",
    "traffic jam",
    "minor scratch",
    "cracked windshield",
    "power outage",
    "water leakage",
    "late arrival",
    "unexcused absence",
    "sleeping on duty",
    "faulty camera",
    "slow internet",
    "broken office equipment",
    "open door",
    "open window at night",
    "illegal dumping",
    "broken street sign",
    "street light outage",
    "barking dog",
    "youth loitering",
    "minor argument",
    "lost id card",
  ],
};

/**
 * Scan crime type + description for danger keywords.
 * An occurrence covered by a longer phrase is suppressed, so specific
 * phrases like "xayawaan dhintay" (LOW) beat the substring "dhintay"
 * (CRITICAL). Among the remaining matches the highest severity wins.
 * Returns { level: 'CRITICAL'|'HIGH'|'MEDIUM'|'LOW'|null, matched: [...] }
 */
function predictSeverityFromText(crimeType, description) {
  const text = `${crimeType || ''} ${description || ''}`.toLowerCase();
  const LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

  // Collect every keyword occurrence with its position
  const occ = [];
  for (let rank = 0; rank < LEVELS.length; rank++) {
    for (const word of SEVERITY_KEYWORDS[LEVELS[rank]]) {
      let idx = text.indexOf(word);
      while (idx !== -1) {
        occ.push({ s: idx, e: idx + word.length, level: LEVELS[rank], rank, word });
        idx = text.indexOf(word, idx + 1);
      }
    }
  }
  if (occ.length === 0) return { level: null, matched: [] };

  // Drop occurrences fully covered by a strictly longer phrase
  const kept = occ.filter(o => !occ.some(p =>
    p !== o && p.s <= o.s && p.e >= o.e && (p.e - p.s) > (o.e - o.s)
  ));

  // Highest severity among what remains
  const bestRank = Math.min(...kept.map(o => o.rank));
  const level = LEVELS[bestRank];
  const matched = [...new Set(kept.filter(o => o.rank === bestRank).map(o => o.word))];
  return { level, matched };
}



const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:5001';

// Cluster detection threshold: how many P2/P3 incidents in the same district
// within the time window triggers a "crime cluster" alert.
const CLUSTER_THRESHOLD = 3;
const CLUSTER_WINDOW_HOURS = 24;

// v78: crime-type cluster — if the SAME dangerous crime type recurs in a
// district within the window, raise a dedicated alert.
const TYPE_CLUSTER_THRESHOLD = 3;
// Somali keywords for the dangerous crime types we track for repeats.
const DANGEROUS_TYPE_KEYWORDS = {
  dil: ['dil', 'dilis', 'dhimasho', 'murder', 'homicide', 'gacan ku dhiigle'],
  kufsi: ['kufsi', 'kufsasho', 'rape'],
  qarax: ['qarax', 'bambo', 'explosion', 'bomb', 'ied'],
  afduub: ['afduub', 'afduubasho', 'kidnap', 'kidnapping', 'la afduubtay'],
};

/**
 * Trigger AI engine to auto-analyze after a new report is submitted.
 * Runs in the background — does NOT block the API response.
 */
const triggerAutoAnalysis = async (districtId) => {
  try {
    const response = await axios.post(
      `${AI_ENGINE_URL}/analyze-report`,
      { district_id: districtId },
      { timeout: 30000 }
    );
    console.log('🤖 Auto-analysis:', response.data.message);
    return response.data;
  } catch (error) {
    // AI engine being down should not break report submission
    console.error('⚠️  Auto-analysis skipped (AI engine unreachable):', error.message);
    return null;
  }
};

/**
 * Check if a district has crossed the crime-cluster threshold.
 * Returns cluster info if a cluster is detected, otherwise null.
 */
const detectCluster = async (districtId) => {
  try {
    const [rows] = await pool.query(
      `SELECT COUNT(*) as incident_count,
              MIN(occurred_at) as first_incident,
              MAX(occurred_at) as last_incident
       FROM crime_reports
       WHERE district_id = ?
         AND severity IN ('P2','P3')
         AND occurred_at >= NOW() - INTERVAL ? HOUR`,
      [districtId, CLUSTER_WINDOW_HOURS]
    );

    const count = rows[0].incident_count;

    if (count >= CLUSTER_THRESHOLD) {
      // Get district name + breakdown by crime type
      const [districtRows] = await pool.query(
        'SELECT name FROM districts WHERE id = ?',
        [districtId]
      );

      const [breakdown] = await pool.query(
        `SELECT cr.crime_type_text as crime_type, COUNT(*) as count
         FROM crime_reports cr
         WHERE cr.district_id = ?
           AND cr.severity IN ('P2','P3')
           AND cr.occurred_at >= NOW() - INTERVAL ? HOUR
         GROUP BY cr.crime_type_text
         ORDER BY count DESC`,
        [districtId, CLUSTER_WINDOW_HOURS]
      );

      return {
        is_cluster: true,
        district_id: districtId,
        district_name: districtRows[0]?.name || 'Unknown',
        incident_count: count,
        window_hours: CLUSTER_WINDOW_HOURS,
        breakdown,
      };
    }

    return null;
  } catch (error) {
    console.error('Cluster detection error:', error.message);
    return null;
  }
};

/**
 * v78: Detect a recurring DANGEROUS crime type in a district.
 * If the same tracked type (dil/kufsi/qarax/afduub) occurs
 * TYPE_CLUSTER_THRESHOLD+ times within the window → return cluster info.
 */
const detectTypeCluster = async (districtId) => {
  try {
    const [rows] = await pool.query(
      `SELECT cr.id, COALESCE(ct.name, cr.crime_type_text) AS crime_type,
              cr.occurred_at
       FROM crime_reports cr
       LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
       WHERE cr.district_id = ?
         AND cr.occurred_at >= NOW() - INTERVAL ? HOUR`,
      [districtId, CLUSTER_WINDOW_HOURS]
    );

    // Bucket reports into our tracked dangerous types by keyword match
    const counts = {};
    for (const r of rows) {
      const txt = (r.crime_type || '').toLowerCase();
      for (const [type, keywords] of Object.entries(DANGEROUS_TYPE_KEYWORDS)) {
        if (keywords.some(k => txt.includes(k))) {
          counts[type] = (counts[type] || 0) + 1;
          break;
        }
      }
    }

    // Find any tracked type that crossed the threshold
    const triggered = Object.entries(counts)
      .filter(([, c]) => c >= TYPE_CLUSTER_THRESHOLD)
      .sort((a, b) => b[1] - a[1]);

    if (triggered.length === 0) return null;

    const [districtRows] = await pool.query('SELECT name FROM districts WHERE id = ?', [districtId]);
    const [topType, topCount] = triggered[0];

    return {
      is_type_cluster: true,
      district_id: districtId,
      district_name: districtRows[0]?.name || 'Unknown',
      crime_type: topType,
      incident_count: topCount,
      window_hours: CLUSTER_WINDOW_HOURS,
      all_triggered: triggered.map(([t, c]) => ({ crime_type: t, count: c })),
    };
  } catch (error) {
    console.error('Type-cluster detection error:', error.message);
    return null;
  }
};

module.exports = {
  triggerAutoAnalysis,
  predictSeverityFromText,
  SEVERITY_KEYWORDS,
  detectCluster,
  detectTypeCluster,
  CLUSTER_THRESHOLD,
  TYPE_CLUSTER_THRESHOLD,
  CLUSTER_WINDOW_HOURS,
};
