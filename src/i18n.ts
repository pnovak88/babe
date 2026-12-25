const messages = {
  cs: {
    log: "Zapsat",
    totalSleep: "Celková doba spánku",
    sleeping: "Spánek probíhá",
    intervalStart: "Začátek",
    intervalEnd: "Konec",
    invalidInterval: "Začátek a konec musí být platné a konec nesmí předcházet začátku.",
    overlappingInterval: "Úsek se překrývá s jiným záznamem.",
    intervalChanged: "Stav spánku se změnil. Záznamy byly obnoveny.",
    sleepStarted: "Spánek zahájen.",
    sleepEnded: "Spánek ukončen.",
    brand: "Deníček miminka",
    navigation: "Hlavní navigace",
    language: "Jazyk",
    overview: "Přehled",
    overviewTitle: "Přehled péče",
    overviewDescription: "Krmení a přebalení za posledních 24 hodin a dnešní spánek.",
    charts: "Grafy",
    chartsDescription: "Denní počty a doby trvání ve vybraném období.",
    records: "Záznamy",
    recordsDescription: "Procházejte a upravujte uložené úkony.",
    connectionError: "Spojení se serverem se nezdařilo.",
    invalidEntry: "Vyberte platný úkon a čas v minulosti nebo právě teď.",
    missingEntry: "Záznam už neexistuje.",
    changesSaved: "Změny byly uloženy.",
    activitySaved: "Úkon byl zaznamenán.",
    invalidDateTime: "Zadejte platné datum a čas.",
    retry: "Zkusit znovu",
    loading: "Načítám záznamy…",
    savedRecords: "Uložené záznamy",
    noRecords: "Zatím tu nejsou žádné záznamy.",
    edit: "Upravit",
    delete: "Smazat",
    showMore: "Zobrazit další",
    editRecord: "Upravit záznam",
    enterActivityTime: "Zadat čas úkonu",
    activity: "Úkon",
    dateAndTime: "Datum a čas",
    cancel: "Zrušit",
    save: "Uložit",
    deleteRecord: "Smazat záznam?",
    recordDeleted: "Záznam byl smazán.",
    sinceLast: "Od posledního úkonu",
    logNow: "Zapsat teď",
    enterTime: "Zadat čas",
    timeline: "Časová osa",
    justNow: "Právě teď",
    lessThanMinute: "méně než 1 min",
    after: "Po",
    noRecordsForDay: "V tento den tu nejsou žádné záznamy.",
    noRecentRecords: "Za posledních 24 hodin tu nejsou žádné záznamy.",
    chartPeriod: "Období grafu",
    from: "Od",
    to: "Do",
    invalidRange: "Vyberte platné počáteční a koncové datum.",
    chartDays: "Zobrazeny jsou dny se záznamy.",
    noRecordsForPeriod: "Ve vybraném období nejsou žádné záznamy.",
  },
  en: {
    log: "Log",
    totalSleep: "Total sleep",
    sleeping: "Sleeping",
    intervalStart: "Start",
    intervalEnd: "End",
    invalidInterval: "Enter a valid start and end. The end must be at or after the start.",
    overlappingInterval: "This interval overlaps another record.",
    intervalChanged: "Sleep status changed. Records have been refreshed.",
    sleepStarted: "Sleep started.",
    sleepEnded: "Sleep ended.",
    brand: "Baby Diary",
    navigation: "Main navigation",
    language: "Language",
    overview: "Overview",
    overviewTitle: "Care overview",
    overviewDescription: "Feedings and diaper changes in the last 24 hours, plus today’s sleep.",
    charts: "Charts",
    chartsDescription: "Daily activity counts and durations for the selected period.",
    records: "Records",
    recordsDescription: "Browse and edit recorded activities.",
    connectionError: "Could not connect to the server.",
    invalidEntry: "Choose a valid activity and a time that is now or in the past.",
    missingEntry: "This record no longer exists.",
    changesSaved: "Changes saved.",
    activitySaved: "Activity recorded.",
    invalidDateTime: "Enter a valid date and time.",
    retry: "Try again",
    loading: "Loading records…",
    savedRecords: "Saved records",
    noRecords: "There are no records yet.",
    edit: "Edit",
    delete: "Delete",
    showMore: "Show more",
    editRecord: "Edit record",
    enterActivityTime: "Enter activity time",
    activity: "Activity",
    dateAndTime: "Date and time",
    cancel: "Cancel",
    save: "Save",
    deleteRecord: "Delete this record?",
    recordDeleted: "Record deleted.",
    sinceLast: "Time since last activity",
    logNow: "Log now",
    enterTime: "Enter time",
    timeline: "Timeline",
    justNow: "Just now",
    lessThanMinute: "less than 1 min",
    after: "After",
    noRecordsForDay: "No activities were recorded on this day.",
    noRecentRecords: "No activities were recorded in the last 24 hours.",
    chartPeriod: "Chart date range",
    from: "From",
    to: "To",
    invalidRange: "Choose a valid start and end date.",
    chartDays: "Only dates with records are shown.",
    noRecordsForPeriod: "No activities were recorded in the selected period.",
  },
} satisfies Record<'cs' | 'en', Record<string, string>>;

export type Language = keyof typeof messages;
export type MessageKey = keyof typeof messages.cs;
export const languageKey = 'babe-language';

export function initialLanguage(): Language {
  try {
    return localStorage.getItem(languageKey) === 'en' ? 'en' : 'cs';
  } catch {
    return 'cs';
  }
}

export function getLocale(language: Language) {
  return locales[language];
}

function createLocale(language: Language) {
  const locale = language === 'en' ? 'en-GB' : 'cs-CZ';
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return {
    language,
    messages: messages[language],
    formatTime: time.format,
    formatDay: (day: string) => date.format(new Date(day + 'T12:00')),
    dateTime: (at: number) => date.format(at) + ' · ' + time.format(at),
  };
}

const locales = { cs: createLocale('cs'), en: createLocale('en') };
export type Locale = ReturnType<typeof createLocale>;
