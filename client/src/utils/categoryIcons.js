import { getCustomCategoryIconUrl } from "./mediaUrl.js";
export { getCustomCategoryIconUrl };
import {
    MusicIcon,
    TechnologyIcon,
    SportsIcon,
    ArtsIcon,
    ScienceIcon,
    FitnessIcon,
    WellnessIcon,
    CultureIcon,
    DrinkIcon,
    ComedyIcon,
    GamingIcon,
    OutdoorIcon,
    PhotographyIcon,
    FilmIcon,
    TheaterIcon,
    DanceIcon,
    FashionIcon,
    LiteratureIcon,
    NetworkingIcon,
    CharityIcon,
    DesignIcon,
    FinanceIcon,
    RoboticsIcon,
    AstronomyIcon,
    SpeakingIcon,
    CodingIcon,
    WorkshopIcon,
    FoodIcon,
    BusinessIcon,
    EducationIcon,
    HealthIcon,
    CommunityIcon,
    TravelIcon,
    DefaultCategoryIcon,
} from "../components/Icon";

/**
 * Comprehensive single-type category -> Icon component map.
 * Supports case-insensitive lookup as well as keyword/slug fallbacks
 * so custom organizer categories also receive relevant icons automatically.
 */
export const CATEGORY_ICON_MAP = {
    music: MusicIcon,
    concerts: MusicIcon,
    technology: TechnologyIcon,
    tech: TechnologyIcon,
    art: ArtsIcon,
    arts: ArtsIcon,
    science: ScienceIcon,
    sports: SportsIcon,
    fitness: FitnessIcon,
    business: BusinessIcon,
    food: FoodIcon,
    culinary: FoodIcon,
    education: EducationIcon,
    health: HealthIcon,
    wellness: WellnessIcon,
    culture: CultureIcon,
    drink: DrinkIcon,
    drinks: DrinkIcon,
    comedy: ComedyIcon,
    gaming: GamingIcon,
    esports: GamingIcon,
    travel: TravelIcon,
    outdoor: OutdoorIcon,
    outdoors: OutdoorIcon,
    nature: OutdoorIcon,
    community: CommunityIcon,
    photography: PhotographyIcon,
    film: FilmIcon,
    cinema: FilmIcon,
    theater: TheaterIcon,
    theatre: TheaterIcon,
    dance: DanceIcon,
    fashion: FashionIcon,
    literature: LiteratureIcon,
    books: LiteratureIcon,
    networking: NetworkingIcon,
    charity: CharityIcon,
    volunteering: CharityIcon,
    design: DesignIcon,
    finance: FinanceIcon,
    robotics: RoboticsIcon,
    astronomy: AstronomyIcon,
    space: AstronomyIcon,
    conference: SpeakingIcon,
    speaking: SpeakingIcon,
    coding: CodingIcon,
    hackathon: CodingIcon,
    workshop: WorkshopIcon,
    diy: WorkshopIcon,
};

const KEYWORD_ICON_RULES = [
    [/music|concert|band|dj|jazz|symphony|audio/, MusicIcon],
    [/robot|ai|drone|automation|hardware/, RoboticsIcon],
    [/code|software|dev|hackathon|programming|web/, CodingIcon],
    [/tech|digital|cyber|cloud|data/, TechnologyIcon],
    [/science|lab|physics|chem|bio|stem/, ScienceIcon],
    [/astro|space|planet|star|cosmos/, AstronomyIcon],
    [/art|paint|sculpt|gallery|draw|craft/, ArtsIcon],
    [/design|ux|ui|creative|graphic|typography/, DesignIcon],
    [/sport|football|soccer|cricket|basket|tennis|league/, SportsIcon],
    [/fit|run|marathon|gym|yoga|cardio|workout/, FitnessIcon],
    [/health|med|clinic|nutrition|doctor/, HealthIcon],
    [/well|mind|meditat|spa|holistic|retreat/, WellnessIcon],
    [/food|cook|chef|bake|culinary|dining|gastro/, FoodIcon],
    [/drink|coffee|tea|wine|brew|mixology|beverage/, DrinkIcon],
    [/biz|business|startup|corp|leader|enterprise|founder/, BusinessIcon],
    [/finan|invest|wealth|bank|market|fintech|econ/, FinanceIcon],
    [/edu|learn|school|uni|academic|lecture|course|tutor/, EducationIcon],
    [/cultur|herit|museum|tradition|history|festival/, CultureIcon],
    [/comed|standup|improv|humor|laugh/, ComedyIcon],
    [/game|gaming|esport|lan|arcade|board/, GamingIcon],
    [/travel|tour|trip|flight|expedition|journey/, TravelIcon],
    [/outdoor|hike|camp|trail|park|mountain/, OutdoorIcon],
    [/communit|social|civic|local|meet|neighbor/, CommunityIcon],
    [/photo|camera|lens|portrait/, PhotographyIcon],
    [/film|movie|cinema|screen|docu/, FilmIcon],
    [/theat|stage|drama|play|acting|broadway/, TheaterIcon],
    [/dance|ballet|salsa|choreo/, DanceIcon],
    [/fashion|style|runway|apparel|cloth/, FashionIcon],
    [/book|lit|poetry|read|author|write/, LiteratureIcon],
    [/netw|career|job|recruit|mixer/, NetworkingIcon],
    [/charit|fundrais|nonprofit|donat|volunteer/, CharityIcon],
    [/work|diy|maker|build/, WorkshopIcon],
    [/talk|speak|podcast|summit|panel/, SpeakingIcon],
];

/**
 * Resolves the most appropriate icon component for a single-type category name or object.
 */
export const getCategoryIcon = (category) => {
    const rawName = typeof category === "object" ? category?.name || category?.slug : category;
    const normalized = String(rawName || "").trim().toLowerCase();
    if (!normalized) return DefaultCategoryIcon;

    if (CATEGORY_ICON_MAP[normalized]) {
        return CATEGORY_ICON_MAP[normalized];
    }

    for (const [pattern, IconComp] of KEYWORD_ICON_RULES) {
        if (pattern.test(normalized)) {
            return IconComp;
        }
    }

    return DefaultCategoryIcon;
};
