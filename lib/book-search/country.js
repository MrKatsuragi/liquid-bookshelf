const countryCodeList = `AF AL DZ AS AD AO AI AQ AG AR AM AW AX AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW`.split(' ');

const countryLanguageDefaults = {
  TR: 'tr', DE: 'de', AT: 'de', CH: 'de', LI: 'de',
  GB: 'en', US: 'en', CA: 'en',
};
const countrySearchAliases = {
  TR: 'tur turkey türkiye',
  DE: 'deu deutschland germany',
  GB: 'uk united kingdom britain',
  US: 'usa united states america',
  KR: 'south korea korea republic of korea',
  NZ: 'new zealand',
  ZA: 'south africa',
};

export function normalizeCountryCode(value = '') {
  const normalized = String(value || '').trim().toUpperCase();
  return countryCodeList.includes(normalized) ? normalized : '';
}

export function shouldAutoDetectCountry({ userId = '', profileReady = false, countryCode = '', countryInitializedAt = '', attemptedUserId = '' } = {}) {
  return Boolean(
    userId
      && profileReady
      && !normalizeCountryCode(countryCode)
      && !countryInitializedAt
      && attemptedUserId !== userId,
  );
}

export function supportedCountryCodes() {
  return [...countryCodeList];
}

// The app's own language for a reader's location: Turkish in Türkiye, German in the
// German-speaking countries and the Netherlands (the owner's choice), English everywhere else.
const appLanguageByCountry = { TR: 'tr', DE: 'de', AT: 'de', CH: 'de', LI: 'de', LU: 'de', NL: 'de' };
export function countryAppLanguage(countryCode = '') {
  return appLanguageByCountry[normalizeCountryCode(countryCode)] || 'en';
}

export function countryDefaultLanguage(countryCode = '') {
  return countryLanguageDefaults[normalizeCountryCode(countryCode)] || '';
}

export function countryNames(locale = 'en') {
  const displayNames = typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames([locale], { type: 'region' })
    : null;
  const englishDisplayNames = typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;
  return countryCodeList
    .map((code) => ({
      code,
      name: displayNames?.of(code) || code,
      englishName: englishDisplayNames?.of(code) || code,
      searchAliases: countrySearchAliases[code] || '',
    }))
    .sort((left, right) => left.name.localeCompare(right.name, locale));
}

export function filterCountryOptions(options, query = '') {
  const normalized = String(query || '').trim().toLocaleLowerCase();
  if (!normalized) return options;
  return options
    .filter(({ code, name, englishName, searchAliases }) => {
      const searchable = `${code} ${name} ${englishName || ''} ${searchAliases || ''}`.toLocaleLowerCase();
      return searchable.includes(normalized);
    })
    .sort((left, right) => countrySearchScore(left, normalized) - countrySearchScore(right, normalized));
}

function countrySearchScore({ code, name, englishName, searchAliases }, query) {
  const codeValue = code.toLocaleLowerCase();
  const names = [name, englishName, ...(searchAliases || '').split(' ')].filter(Boolean)
    .map((value) => String(value).toLocaleLowerCase());
  if (codeValue === query) return 0;
  if (names.some((value) => value === query)) return 1;
  if (names.some((value) => value.startsWith(query))) return 2;
  if (codeValue.startsWith(query)) return 3;
  if (names.some((value) => value.includes(query))) return 4;
  return 5;
}
