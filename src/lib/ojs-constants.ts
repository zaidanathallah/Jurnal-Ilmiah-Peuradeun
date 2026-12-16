export const BASE_PATH = "/index.php/jipeuradeun";

export const EXTERNAL_LINKS = {
  scopus: "https://www.scopus.com/sourceid/21101176849",
  wos: "https://mjl.clarivate.com/search-results?issn=2338-8617&hide_exact_match_fl=true&utm_source=mjl&utm_medium=share-by-link&utm_campaign=search-results-share-these-results",
  sinta: "https://sinta.kemdiktisaintek.go.id/journals/profile/1038",
  copernicus: "https://journals.indexcopernicus.com/search/journal/issue?issueId=all&journalId=31386",
  googleScholar: "https://scholar.google.co.id/citations?user=dPKTQQwAAAAJ&hl=id",
  editorInChiefScholar: "https://scholar.google.co.id/citations?user=cwUcbUQAAAAJ&hl=id&oi=ao",
  managingEditorScholar: "https://scholar.google.co.id/citations?hl=id&user=Sa6X1ZcAAAAJ",
  issnPrint: "https://issn.perpusnas.go.id/terbit/detail/1377661617",
  issnOnline: "https://issn.perpusnas.go.id/terbit/detail/1429414056",
  crossref: "https://search.crossref.org/?q=+2443-2067&from_ui=yes",
  scad: "https://www.scadindependent.org",
  scimago: "https://www.scimagojr.com/journalsearch.php?q=21101176849&tip=sid&exact=no",
  statcounter: "https://statcounter.com/p13366223/summary/?guest=1",
  flagCounter: "https://info.flagcounter.com/m80M",
  instagram: "https://www.instagram.com/scadindependent",
  ccBySa: "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;

export const FLAG_COUNTER_ROWS: ReadonlyArray<
  ReadonlyArray<{ code: string; name: string; count: string }>
> = [
  [
    { code: "ID", name: "Indonesia", count: "7,142" },
    { code: "FR", name: "France", count: "123" },
    { code: "JP", name: "Japan", count: "69" },
  ],
  [
    { code: "US", name: "United States", count: "1,155" },
    { code: "CN", name: "China", count: "112" },
    { code: "TR", name: "Turkey", count: "60" },
  ],
  [
    { code: "MY", name: "Malaysia", count: "400" },
    { code: "SG", name: "Singapore", count: "104" },
    { code: "NL", name: "Netherlands", count: "51" },
  ],
  [
    { code: "IN", name: "India", count: "354" },
    { code: "GB", name: "United Kingdom", count: "99" },
    { code: "PL", name: "Poland", count: "50" },
  ],
  [
    { code: "PH", name: "Philippines", count: "346" },
    { code: "DE", name: "Germany", count: "95" },
    { code: "TH", name: "Thailand", count: "46" },
  ],
];

export const JOURNAL_META = {
  title: "Jurnal Ilmiah Peuradeun",
  subtitle: "The Indonesian Journal of the Social Sciences",
  acronym: "JIP",
  issnPrint: "2338-8617",
  issnOnline: "2443-2067",
  doiPrefix: "10.26811",
  editorInChief: "Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.",
  managingEditor: "Ramzi Murziqin, S.HI., MA.",
  publisher: "SCAD Independent",
  country: "Indonesia",
  frequency: "3 issues per year (January, May, and September)",
  accreditation: "Sinta 1 (SK Dirjen Diktiristek No. 72/E/KPT/2024, 1 April 2024)",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  licenseName: "Creative Commons Attribution-ShareAlike 4.0 International License",
  adminEmail: "info.jip@scadindependent.com",
  siteUrl: `${(
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).replace(/\/+$/, "")}/index.php/jipeuradeun`,
};

export interface IndexerBadge {
  name: string;
  image: string;
  url: string;
}

export const INDEXED_BY_LIST: IndexerBadge[] = [
  {
    name: "Web of Science-ESCI",
    image: "/images/peuradeun/idx-wos.jpg",
    url: "https://mjl.clarivate.com/search-results?issn=2338-8617&hide_exact_match_fl=true&utm_source=mjl&utm_medium=share-by-link&utm_campaign=search-results-share-these-results",
  },
  {
    name: "Scopus",
    image: "/images/peuradeun/idx-scopus.png",
    url: "https://www.scopus.com/sourceid/21101176849",
  },
  {
    name: "Sinta",
    image: "/images/peuradeun/idx-sinta.png",
    url: "https://sinta.kemdiktisaintek.go.id/journals/profile/1038",
  },
  {
    name: "Index Copernicus International",
    image: "/images/peuradeun/idx-copernicus.png",
    url: "https://journals.indexcopernicus.com/search/journal/issue?issueId=all&journalId=31386",
  },
  {
    name: "ERIH PLUS",
    image: "/images/peuradeun/idx-erihplus.png",
    url: "https://kanalregister.hkdir.no/publiseringskanaler/erihplus/periodical/info?id=498317",
  },
  {
    name: "Scilit",
    image: "/images/peuradeun/idx-scilit.png",
    url: "https://www.scilit.net/wcg/container_group/31110",
  },
  {
    name: "BASE",
    image: "/images/peuradeun/idx-base.png",
    url: "https://www.base-search.net/Search/Results?q=dccoll%3Aftjscadindepende&refid=dclink",
  },
  {
    name: "OAJI",
    image: "/images/peuradeun/idx-oaji.jpg",
    url: "https://oaji.net/journal-detail.html?number=745",
  },
  {
    name: "EUROPUB",
    image: "/images/peuradeun/idx-europub.svg",
    url: "https://europub.co.uk/journals/jurnal-ilmiah-peuradeun-J-29077",
  },
  {
    name: "Dimensions Index",
    image: "/images/peuradeun/idx-dimensions.png",
    url: "https://app.dimensions.ai/discover/publication?search_mode=content&search_text=peuradeun&search_type=kws&search_field=full_search",
  },
  {
    name: "ROAD",
    image: "/images/peuradeun/idx-road.png",
    url: "https://road.issn.org/issn/2443-2067#.WWeoWIiGPIU",
  },
  {
    name: "One Search",
    image: "/images/peuradeun/idx-onesearch.png",
    url: "https://onesearch.id/Search/Results?filter%5b%5d=repoId:IOS3979",
  },
  {
    name: "Sherpa Romeo",
    image: "/images/peuradeun/idx-sherpa.jpg",
    url: "https://openpolicyfinder.jisc.ac.uk/publication/37275",
  },
  {
    name: "Crossref",
    image: "/images/peuradeun/idx-crossref.svg",
    url: "https://search.crossref.org/?q=+2443-2067&from_ui=yes",
  },
  {
    name: "Google Scholar",
    image: "/images/peuradeun/idx-scholar.jpg",
    url: "https://scholar.google.co.id/citations?user=dPKTQQwAAAAJ&hl=id",
  },
  {
    name: "AskBisht",
    image: "/images/peuradeun/idx-askbisht.png",
    url: "https://askbisht.com/journals/jurnal-ilmiah-peuradeun",
  },
  {
    name: "Scite",
    image: "/images/peuradeun/idx-scite.svg",
    url: "https://scite.ai/journals/jurnal-ilmiah-peuradeun-LGb5",
  },
  {
    name: "MOST Wiedzy",
    image: "/images/peuradeun/idx-mostwiedzy.svg",
    url: "https://mostwiedzy.pl/en/magazine/jurnal-ilmiah-peuradeun,47510-1",
  },
  {
    name: "Garuda",
    image: "/images/peuradeun/idx-garuda.png",
    url: "https://garuda.kemdiktisaintek.go.id/journal/view/10366",
  },
];

export const TOOL_RECOMMENDATIONS = [
  { name: "Mendeley", image: "/images/peuradeun/tool-mendeley.png", url: "https://www.mendeley.com/" },
  { name: "Grammarly", image: "/images/peuradeun/tool-grammarly.png", url: "https://www.grammarly.com/" },
  { name: "QuillBot", image: "/images/peuradeun/tool-quillbot.png", url: "https://quillbot.com/" },
  { name: "Turnitin", image: "/images/peuradeun/tool-turnitin.jpg", url: "https://www.turnitin.com/" },
];

export const SUBMISSION_CHECKLIST = [
  "The submission has not been previously published, nor is it before another journal for consideration (or an explanation has been provided in Comments to the Editor).",
  "The submission file is in OpenOffice, Microsoft Word, PDF, or RTF document file format.",
  "Where available, URLs and active DOI links for the references have been provided.",
  "The text is single-spaced; uses a 12-point font; employs italics rather than underlining (except with URL addresses); and all illustrations, figures, and tables are placed within the text at the appropriate points.",
  "The text adheres to the stylistic and bibliographic requirements (APA 7th Edition) outlined in the Author Guidelines.",
  "Manuscript has been anonymized for double-blind peer review (no author names or identifying metadata inside the body text).",
];
