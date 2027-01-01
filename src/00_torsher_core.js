// === TORSHER_CORE_BEGIN ===
(function (root) {
  'use strict';

  var CORE_API_VERSION = 1;
  var PLUGIN_ID = 'ru_only_main';
  var PLUGIN_VER = 'v0.99.172';
  var PLUGIN_VER_STR = '0.99.171';
  var PLUGIN_VER_NUM = 10058;

  // --- Pure date helpers (ES5/ES2020, zero Intl) ---
  function pad2(n) {
    return n < 10 ? ('0' + n) : String(n);
  }

  function formatYmdFromDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatYmdFromUtcDate(d) {
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function parseYmdParts(ymd) {
    var m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return { y: parseInt(m[1], 10), m: parseInt(m[2], 10), d: parseInt(m[3], 10) };
  }

  function formatTodayCore(overrideYmd) {
    if (overrideYmd && parseYmdParts(overrideYmd)) return String(overrideYmd);
    return formatYmdFromDate(new Date());
  }

  function formatDateOffsetCore(days, baseYmd) {
    var p = parseYmdParts(baseYmd);
    if (p) {
      var u = new Date(Date.UTC(p.y, p.m - 1, p.d + (Number(days) || 0)));
      return formatYmdFromUtcDate(u);
    }
    var d = new Date();
    d.setDate(d.getDate() + (Number(days) || 0));
    return formatYmdFromDate(d);
  }

  function computeRecent3YCore(baseYmd) {
    var p = parseYmdParts(baseYmd);
    var yr = p ? p.y : new Date().getFullYear();
    return (yr - 3) + '-01-01';
  }

  // --- Catalog constants & presets (single source of truth) ---
  var GENRE = {
    ACTION: 28,
    ADVENTURE: 12,
    ANIMATION: 16,
    COMEDY: 35,
    CRIME: 80,
    DRAMA: 18,
    FAMILY: 10751,
    FANTASY: 14,
    HISTORY: 36,
    HORROR: 27,
    MYSTERY: 9648,
    MELODRAMA: 10749,
    MUSIC: 10402,
    SCIFI: 878,
    THRILLER: 53,
    WAR: 10752,
    TV_ACTION_ADV: 10759,
    TV_SCIFI_FANTASY: 10765,
    SOAP: 10766,
    TV_WAR_POLITICS: 10768
  };

  // Классификатор для разделения TMDB TV-жанра 10765 на «Научную фантастику» и «Фэнтези»
  var SCIFI_KEYWORDS_RE = /(космос|космич|планет|галактик|звездол[её]т|орбит|астронавт|космонавт|инопланет|пришельц|марс\b|робот|киборг|андроид|искусственн\S*\s+интеллект|нейросет|кибер|хакер|виртуальн|матриц|клон|мутант|мутаци|вирус|пандеми|эпидеми|постапокалип|апокалипс|выживш|будущ|путешеств\S*\s+во\s+времен|петл\S*\s+времен|машин\S*\s+времен|параллельн\S*\s+мир|параллельн\S*\s+вселен|мультивселен|лаборатори|эксперимент|уч[её]н|научн|технолог|днк|генети|телепорт|антиутопи|дистопи|аномали|бункер|ядерн|радиац|зомби|экзоскелет|голограмм|симуляци|квант|sci-?fi|space|planet|galaxy|starship|spaceship|alien|extraterrestrial|robot|cyborg|android|artificial intelligence|cyberpunk|virtual reality|clone|mutant|virus|apocalyp|dystopi|time travel|time loop|parallel universe|multiverse|laboratory|experiment|scientist|technology|genetic|teleport|bunker|nuclear|zombie|simulation|quantum)/gi;
  // Стоп-фильтр для раздела «Аниме (для девушек)»: отсекаем жестокость, кровь и эротику/этти
  var ANIME_GIRLS_BLOCK_RE = /(хентай|этти|ecchi|hentai|эроти|порно|сексуальн|обнаж|пошл|разврат|18\+|nsfw|bdsm|фетиш|суккуб|нижн\S*\s+бель|кровав|кровопролит|расчлен|пытк|резн[яюи]|бойн[яюи]|маньяк|каннибал|смертельн\S*\s+игр|зомби|апокалипсис|изнасил|gore|brutal|massacre|slaughter|torture|serial killer|cannibal|bloodbath|nudity|erotic)/i;

  // Классификаторы для раздела «ТВ-шоу» (российские ТВ- и онлайн-шоу)
  var SHOWS_HUMOR_RE = /(квн|камеди|comedy|стендап|stand[\s-]?up|пельмен|импровиз|юмор|комик|смех|шутк|розыгрыш|прожарк|чбд|что было дальше|зв[её]зды|лига смеха|однажды в россии|вечерний ургант|шоу воли|кстати|кривое зеркало|аншлаг|убойная лига|открытый микрофон|большое шоу|женский стендап|наша russia|да[её]шь молод[её]жь|6 кадров|городок|прожекторперисхилтон)/i;
  var SHOWS_ENTERTAINMENT_RE = /(танц|л[её]д|ледник|голос\b|маск[аи]|песн|музык|вокал|суперстар|ну-?ка|точь-в-точь|один в один|фабрик\S*\s+зв|концерт|шоу талантов|аватар|дуэт|битв\S*\s+поколен|конфетк|угадай мелоди|три аккорда|перепой|музыкальная интуиция|синяя птица|ты супер|по[её]м на кухне)/i;
  var SHOWS_QUIZ_RE = /(что\??\s*где\??\s*когда|сто к одному|своя игра|поле чудес|кто хочет стать миллионером|слабое звено|умниц|эрудит|интеллект|викторин|знаток|игр[аы]\s+разума|брейн-?ринг|где логик|двое на миллион|устами младенца|пять к одному|самый умный|игра в кино|назад в будущее|вопрос\S*\s+и\s+ответ|квиз|угадай|телеигр)/i;

  var FANTASY_KEYWORDS_RE = /(маги[яюией]|магическ|волшеб|чароде|ведьм|колдун|колдовств|дракон|эльф|гном|орк|тролл|гоблин|вампир|оборотен|демон|дьявол|ангел|богин|миф|проклят|прокляти|закляти|заклинани|сказк|сказочн|королевств|принц|принцесс|рыцар|трон|фэнтези|сверхъестествен|призрак|привиден|нечист|фе[яюий]|монстр|чудовищ|бессмерт|реинкарнац|перерожден|шаман|некромант|алхими|средневеков|царств|богатыр|домово|леший|русалк|джинн|экзорци|fantasy|magic|wizard|witch|sorcer|dragon|elf|elves|dwarf|vampire|werewolf|demon|devil|angel|goddess|myth|curse|spell|fairy|kingdom|prince|princess|knight|sword|throne|supernatural|ghost|monster|immortal|reincarnat|shaman|necromanc|alchem|medieval|exorcis|genie|mermaid)/gi;

  var LEGACY_ROW_ID_MAP = {
    'tr_main_romcom': 'tr_tv_romcom_best',
    'tr_main_drama': 'tr_tv_drama_best',
    'tr_main_history': 'tr_tv_history_best',
    'tr_main_melo_m': 'tr_m_melo_best'
  };

  var OLD_6_DEFAULT_COMBO_ROWS = [
    'ru_new_movies',
    'ru_new_series',
    'ru_new_cartoons_m',
    'w_new_movies',
    'w_new_series',
    'w_new_cartoons_m'
  ];

  var DEFAULT_COMBO_ROWS = [
    'ru_new_movies',
    'ru_new_series',
    'ru_new_cartoons_m',
    'ru_new_cartoons_tv',
    'ru_best_cartoons_tv',
    'w_new_movies',
    'w_new_series',
    'w_new_cartoons_m',
    'w_new_cartoons_tv',
    'w_best_cartoons_tv'
  ];

  function formatRowsCount(n) {
    var mod100 = n % 100;
    var mod10 = n % 10;
    if (mod100 >= 11 && mod100 <= 14) return n + ' рядов';
    if (mod10 === 1) return n + ' ряд';
    if (mod10 >= 2 && mod10 <= 4) return n + ' ряда';
    return n + ' рядов';
  }

  var COMBO_PRESETS = [
    {
      id: 'romance',
      mode: 'combo_romance',
      title: '1. Романтика',
      subtitlePrefix: 'Наше → Мир → Турция → Корея → Аниме',
      subtitlePrefixWorldFirst: 'Мир → Наше → Турция → Корея → Аниме',
      rows: [
        'ru_tv_romcom',
        'ru_tv_romcom_best',
        'ru_tv_drama',
        'ru_tv_drama_best',
        'ru_m_melo',
        'ru_m_melo_best',
        'w_tv_romcom',
        'w_tv_romcom_best',
        'w_tv_drama',
        'w_tv_drama_best',
        'w_m_melo',
        'w_m_melo_best',
        'tr_tv_romcom',
        'tr_tv_romcom_best',
        'tr_tv_drama',
        'tr_tv_drama_best',
        'tr_m_melo',
        'tr_m_melo_best',
        'kr_tv_romcom',
        'kr_tv_romcom_best',
        'kr_tv_drama',
        'kr_tv_drama_best',
        'kr_m_melo',
        'kr_m_melo_best',
        'anime_tv_romcom',
        'anime_tv_romcom_best',
        'anime_tv_drama',
        'anime_tv_drama_best',
        'anime_m_melo',
        'anime_m_melo_best'
      ]
    },
    {
      id: 'scifi_action',
      mode: 'combo_scifi_action',
      title: '2. Фантастика, боевики, триллеры и криминал',
      subtitlePrefix: 'Фантастика/Фэнтези → Боевики → Триллеры, криминал и детективы',
      subtitlePrefixWorldFirst: 'Мир → Наше: Фантастика, Боевики, Триллеры и криминал',
      rows: [
        'w_m_scifi',
        'w_m_scifi_best',
        'w_m_fantasy',
        'w_m_fantasy_best',
        'w_tv_scifi',
        'w_tv_scifi_best',
        'w_tv_fantasy',
        'w_tv_fantasy_best',
        'w_m_action',
        'w_m_action_best',
        'w_tv_action',
        'w_tv_action_best',
        'w_m_thriller',
        'w_m_thriller_best',
        'w_m_crime',
        'w_m_detective',
        'w_tv_detective',
        'w_tv_crime',
        'ru_m_scifi',
        'ru_m_fantasy',
        'ru_m_action',
        'ru_m_thriller',
        'ru_m_detective',
        'ru_tv_scifi',
        'ru_tv_action',
        'ru_tv_detective',
        'ru_tv_crime'
      ]
    },
    {
      id: 'thriller_drama',
      mode: 'combo_thriller_drama',
      title: '3. Триллеры, детективы и драмы',
      subtitlePrefix: 'Наше → Мир',
      subtitlePrefixWorldFirst: 'Мир → Наше',
      rows: [
        'ru_m_thriller',
        'ru_m_thriller_best',
        'ru_m_detective',
        'ru_m_detective_best',
        'ru_m_drama',
        'ru_m_drama_best',
        'ru_tv_detective',
        'ru_tv_detective_best',
        'ru_tv_crime',
        'ru_tv_crime_best',
        'ru_tv_drama',
        'ru_tv_drama_best',
        'w_m_thriller',
        'w_m_thriller_best',
        'w_m_detective',
        'w_m_detective_best',
        'w_m_drama',
        'w_m_drama_best',
        'w_tv_detective',
        'w_tv_detective_best',
        'w_tv_crime',
        'w_tv_crime_best',
        'w_tv_drama',
        'w_tv_drama_best'
      ]
    },
    {
      id: 'comedy',
      mode: 'combo_comedy',
      title: '4. Комедии и лёгкое кино',
      subtitlePrefix: 'Наше → Мир',
      subtitlePrefixWorldFirst: 'Мир → Наше',
      rows: [
        'ru_m_comedy',
        'ru_m_comedy_best',
        'ru_tv_comedy',
        'ru_tv_comedy_best',
        'w_m_comedy',
        'w_m_comedy_best',
        'w_tv_comedy',
        'w_tv_comedy_best'
      ]
    },
    {
      id: 'family',
      mode: 'combo_family',
      title: '5. Семейное и детское',
      subtitlePrefix: 'Мультфильмы → Фильмы (Наше → СССР → Мир)',
      subtitlePrefixWorldFirst: 'Мультфильмы → Фильмы (Мир → Наше → СССР)',
      rows: [
        'ru_new_cartoons_m',
        'ru_best_cartoons_m',
        'ru_new_cartoons_tv',
        'ru_best_cartoons_tv',
        'soviet_cartoons_movie',
        'soviet_cartoons_tv',
        'w_new_cartoons_m',
        'w_best_cartoons_m',
        'w_new_cartoons_tv',
        'w_best_cartoons_tv',
        'ru_m_family',
        'ru_m_family_best',
        'soviet_kids',
        'w_m_family',
        'w_m_family_best'
      ]
    },
    {
      id: 'golden',
      mode: 'combo_golden',
      title: '6. Золотой фонд',
      subtitlePrefix: 'СССР → Мировая классика',
      subtitlePrefixWorldFirst: 'Мировая классика → СССР',
      rows: [
        'soviet_movies',
        'soviet_series',
        'soviet_cartoons_movie',
        'soviet_cartoons_tv',
        'soviet_kids',
        'w_classic_movies',
        'w_classic_series',
        'w_classic_cartoons',
        'w_classic_cartoons_tv'
      ]
    }
  ];


  // --- Pure infoHash extractor ---
  function extractTorrentInfoHash(str) {
    if (!str || typeof str !== 'string') return '';
    var m = str.match(/btih:([a-fA-F0-9]{40}|[a-zA-Z2-7]{32})/i);
    if (m && m[1]) return m[1].toLowerCase();
    var m2 = str.match(/[?&]link=([a-fA-F0-9]{40})/i);
    if (m2 && m2[1]) return m2[1].toLowerCase();
    var m3 = str.match(/^[a-fA-F0-9]{40}$/);
    if (m3) return str.toLowerCase();
    return '';
  }


  // --- Pure catalog & row generator engine ---
  function createCatalogEngine(hooks) {
    hooks = hooks || {};
    var formatToday = hooks.formatToday || function () { return formatTodayCore(); };
    var formatDateOffset = hooks.formatDateOffset || function (days) { return formatDateOffsetCore(days); };
    var getRecent3Y = hooks.getRecent3Y || function () { return computeRecent3YCore(formatToday()); };
    var endpointMetaMap = hooks.endpointMetaMap || null;
    var onDayChanged = typeof hooks.onDayChanged === 'function' ? hooks.onDayChanged : null;

    var cachedDay = '';
    var cachedRuBlocks = null;
    var cachedWorldBlocks = null;
    var cachedTrBlocks = null;
    var cachedKrBlocks = null;
    var cachedInBlocks = null;
    var cachedAnimeBlocks = null;
    var cachedShowsBlocks = null;
    var cachedRowsIndex = null;
    var cachedAllBlocksFlat = null;

  function makeRow(id, title, media, opts) {
    var dateField = media === 'tv' ? 'first_air_date' : 'primary_release_date';
    var base = opts.world ? '' : (opts.country || 'with_origin_country=RU&with_original_language=ru');
    var q = [];
    if (base) q.push(base);
    if (opts.genres) q.push('with_genres=' + opts.genres);
    if (opts.dateGte) q.push(dateField + '.gte=' + opts.dateGte);
    if (opts.dateLte) q.push(dateField + '.lte=' + opts.dateLte);
    if (opts.without) q.push('without_genres=' + opts.without);
    q.push('sort_by=' + (opts.sortBy || (opts.best ? 'vote_average.desc' : (dateField + '.desc'))));
    if (opts.votes) q.push('vote_count.gte=' + opts.votes);
    if (opts.extra) q.push(opts.extra);
    if (opts.subFilter) q.push('_ru_sf=' + opts.subFilter);
    var endpoint = 'discover/' + media + '?' + q.join('&').replace(/\|/g, '%7C');
    var row = {
      id: id,
      title: title,
      endpoint: endpoint,
      isBest: !!opts.best,
      excludeOwn: !!opts.world,
      requireRuLoc: !!opts.requireRuLoc,
      isWorldAnimation: !!(opts.world && opts.isAnimation),
      subFilter: opts.subFilter || ''
    };
    if (endpointMetaMap) endpointMetaMap[endpoint] = {
      excludeOwn: row.excludeOwn,
      requireRuLoc: row.requireRuLoc,
      isWorldAnimation: row.isWorldAnimation,
      subFilter: row.subFilter
    };
    return row;
  }

  function ensureDayCache() {
    var today = formatToday();
    if (cachedDay !== today) {
      cachedDay = today;
      cachedRuBlocks = null;
      cachedWorldBlocks = null;
      cachedTrBlocks = null;
      cachedKrBlocks = null;
      cachedInBlocks = null;
      cachedAnimeBlocks = null;
      cachedShowsBlocks = null;
      cachedRowsIndex = null;
      cachedAllBlocksFlat = null;
      if (onDayChanged) onDayChanged(today);
    }
    return today;
  }

  function getAnimeActionRows() {
    var today = ensureDayCache();
    var recentFrom3Y = getRecent3Y();
    var y2000 = '2000-01-01';
    var jp = 'with_origin_country=JP&with_original_language=ja';
    return [
      makeRow('anime_act_new_tv', 'Новые экшен-аниме сериалы', 'tv', { country: jp, genres: '16,10759', dateGte: recentFrom3Y, dateLte: today, votes: 5, requireRuLoc: true }),
      makeRow('anime_act_best_tv', 'Лучшие экшен-аниме сериалы', 'tv', { country: jp, genres: '16,10759', dateGte: y2000, dateLte: today, best: true, votes: 40, requireRuLoc: true }),
      makeRow('anime_act_scifi_tv', 'Аниме: Фантастика и киберпанк', 'tv', { country: jp, genres: '16,10765', dateGte: y2000, dateLte: today, best: true, votes: 30, requireRuLoc: true }),
      makeRow('anime_act_mystery_tv', 'Аниме: Триллеры и детективы', 'tv', { country: jp, genres: '16,9648', dateGte: y2000, dateLte: today, best: true, votes: 25, requireRuLoc: true }),
      makeRow('anime_act_movies', 'Аниме-фильмы: Экшен и фантастика', 'movie', { country: jp, genres: '16,28', dateGte: y2000, dateLte: today, best: true, votes: 30, requireRuLoc: true })
    ];
  }

  function ensureBlocksLoadedForMeta() {
    getRuBlocksConfig();
    getWorldBlocksConfig();
    getTrBlocksConfig();
    getKrBlocksConfig();
    getInBlocksConfig();
    getAnimeBlocksConfig();
    getAnimeActionRows();
    getShowsBlocksConfig();
  }

  function buildUnifiedGenreRows(cfg) {
    var today = cfg.today;
    var recent = cfg.recent;
    var bestFrom = cfg.bestFrom;
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;
    var mNarrowVotesNew = cfg.mNarrowVotesNew !== undefined ? cfg.mNarrowVotesNew : cfg.mVotesNew;
    var mNarrowVotesBest = cfg.mNarrowVotesBest !== undefined ? cfg.mNarrowVotesBest : cfg.mVotesBest;
    var tvNarrowVotesNew = cfg.tvNarrowVotesNew !== undefined ? cfg.tvNarrowVotesNew : cfg.tvVotesNew;

    function mPair(id, label, genres, votesNew, votesBest) {
      return [
        makeRow(cfg.prefix + '_m_' + id, 'Новые фильмы: ' + label, 'movie', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc,
          genres: genres, dateGte: recent, dateLte: today,
          without: movieJunk, votes: votesNew !== undefined ? votesNew : cfg.mVotesNew
        }),
        makeRow(cfg.prefix + '_m_' + id + '_best', 'Лучшие фильмы: ' + label, 'movie', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc,
          genres: genres, dateGte: bestFrom, dateLte: today,
          without: movieJunk, best: true, votes: votesBest !== undefined ? votesBest : cfg.mVotesBest
        })
      ];
    }

    function tvPair(id, label, genres, votesNew, votesBest, subFilter) {
      return [
        makeRow(cfg.prefix + '_tv_' + id, 'Новые сериалы: ' + label, 'tv', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc,
          genres: genres, dateGte: recent, dateLte: today,
          without: tvJunk, votes: votesNew !== undefined ? votesNew : cfg.tvVotesNew,
          subFilter: subFilter || ''
        }),
        makeRow(cfg.prefix + '_tv_' + id + '_best', 'Лучшие сериалы: ' + label, 'tv', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc,
          genres: genres, dateGte: bestFrom, dateLte: today,
          without: tvJunk, best: true, votes: votesBest !== undefined ? votesBest : cfg.tvVotesBest,
          subFilter: subFilter || ''
        })
      ];
    }

    var movieRows = []
      .concat(mPair('scifi', 'Научная фантастика', GENRE.SCIFI, mNarrowVotesNew, mNarrowVotesBest))
      .concat(mPair('fantasy', 'Фэнтези', GENRE.FANTASY, mNarrowVotesNew, mNarrowVotesBest))
      .concat(mPair('thriller', 'Триллеры', GENRE.THRILLER))
      .concat(mPair('detective', 'Детективы', GENRE.MYSTERY, undefined, mNarrowVotesBest))
      .concat(mPair('crime', 'Криминал', GENRE.CRIME))
      .concat(mPair('action', 'Боевики и приключения', GENRE.ACTION + '%7C' + GENRE.ADVENTURE))
      .concat(mPair('comedy', 'Комедии', GENRE.COMEDY))
      .concat(mPair('melo', 'Мелодрамы', GENRE.MELODRAMA, mNarrowVotesNew))
      .concat(mPair('drama', 'Драмы и мелодрамы', GENRE.DRAMA + '%7C' + GENRE.MELODRAMA))
      .concat(mPair('horror', 'Ужасы', GENRE.HORROR, undefined, mNarrowVotesBest))
      .concat(mPair('history', 'Исторические и военные', GENRE.HISTORY + '%7C' + GENRE.WAR, undefined, mNarrowVotesBest))
      .concat(mPair('family', 'Семейные и детские', GENRE.FAMILY))
      .concat([
        makeRow(cfg.prefix + '_m_doc', 'Новые фильмы: Документальное', 'movie', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc, genres: '99', dateGte: recent, dateLte: today,
          without: GENRE.ANIMATION, votes: mNarrowVotesNew
        }),
        makeRow(cfg.prefix + '_m_doc_best', 'Лучшие фильмы: Документальное', 'movie', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc, genres: '99', dateGte: bestFrom, dateLte: today,
          without: GENRE.ANIMATION, best: true, votes: Math.max(5, Math.round((cfg.mVotesBest || 10) / 2))
        })
      ]);

    var tvRows = []
      .concat(tvPair('scifi', 'Научная фантастика', GENRE.TV_SCIFI_FANTASY, tvNarrowVotesNew, undefined, 'scifi'))
      .concat(tvPair('fantasy', 'Фэнтези', GENRE.TV_SCIFI_FANTASY, tvNarrowVotesNew, undefined, 'fantasy'))
      .concat(tvPair('detective', 'Детективы', GENRE.MYSTERY))
      .concat(tvPair('crime', 'Криминал', GENRE.CRIME))
      .concat(tvPair('action', 'Боевики и приключения', GENRE.TV_ACTION_ADV, tvNarrowVotesNew))
      .concat(tvPair('comedy', 'Комедии', GENRE.COMEDY))
      .concat(tvPair('romcom', 'Романтические комедии', GENRE.COMEDY + ',' + GENRE.DRAMA, tvNarrowVotesNew))
      .concat(tvPair('drama', 'Мелодрамы и драмы', GENRE.DRAMA + '%7C' + GENRE.SOAP))
      .concat(tvPair('history', 'Исторические и военные', GENRE.TV_WAR_POLITICS, tvNarrowVotesNew))
      .concat([
        makeRow(cfg.prefix + '_tv_doc', 'Новые сериалы: Документальное', 'tv', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc, genres: '99', dateGte: recent, dateLte: today,
          without: '10763,10764,10767,' + GENRE.ANIMATION, votes: tvNarrowVotesNew
        }),
        makeRow(cfg.prefix + '_tv_doc_best', 'Лучшие сериалы: Документальное', 'tv', {
          world: cfg.world, country: cfg.country, requireRuLoc: cfg.requireRuLoc, genres: '99', dateGte: bestFrom, dateLte: today,
          without: '10763,10764,10767,' + GENRE.ANIMATION, best: true, votes: Math.max(4, Math.round((cfg.tvVotesBest || 8) / 2))
        })
      ]);

    return { movieRows: movieRows, tvRows: tvRows };
  }

  function getRuBlocksConfig() {
    var today = ensureDayCache();
    if (cachedRuBlocks) return cachedRuBlocks;

    var recentFrom3Y = getRecent3Y();
    var y1992 = '1992-01-01';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;
    var soviet = 'with_origin_country=SU%7CRU&with_original_language=ru';

    var genres = buildUnifiedGenreRows({
      prefix: 'ru',
      world: false,
      today: today,
      recent: recentFrom3Y,
      bestFrom: y1992,
      mVotesNew: 2,
      mNarrowVotesNew: 1,
      mVotesBest: 10,
      tvVotesNew: 2,
      tvNarrowVotesNew: 1,
      tvVotesBest: 8
    });

    cachedRuBlocks = [
      {
        id: 'ru_main_cinema',
        group: 'main',
        title: 'Кино и сериалы (Новые и лучшие)',
        rows: [
          makeRow('ru_new_movies', 'Новое кино', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 3 }),
          makeRow('ru_best_movies', 'Лучшее кино', 'movie', { dateGte: y1992, dateLte: today, without: movieJunk, best: true, votes: 20 }),
          makeRow('ru_new_series', 'Новые сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 3 }),
          makeRow('ru_best_series', 'Лучшие сериалы', 'tv', { dateGte: y1992, dateLte: today, without: tvJunk, best: true, votes: 15 }),
          makeRow('ru_miniseries', 'Мини-сериалы (завершённые)', 'tv', { dateGte: y1992, dateLte: today, without: tvJunk, extra: 'with_type=2&with_status=3', best: true, votes: 5 }),
          makeRow('ru_upcoming_movies', 'Скоро выйдет (наше кино)', 'movie', { dateGte: formatDateOffset(1), dateLte: formatDateOffset(90), without: movieJunk, sortBy: 'popularity.desc' })
        ]
      },
      {
        id: 'ru_main_cartoons',
        group: 'main',
        title: 'Мультфильмы и мультсериалы',
        rows: [
          makeRow('ru_new_cartoons_m', 'Новые мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 2 }),
          makeRow('ru_best_cartoons_m', 'Лучшие мультфильмы', 'movie', { genres: GENRE.ANIMATION, dateGte: y1992, dateLte: today, best: true, votes: 10 }),
          makeRow('ru_new_cartoons_tv', 'Новые мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 2 }),
          makeRow('ru_best_cartoons_tv', 'Лучшие мультсериалы', 'tv', { genres: GENRE.ANIMATION, dateGte: y1992, dateLte: today, best: true, votes: 5 })
        ]
      },
      {
        id: 'ru_soviet',
        group: 'soviet',
        inMain: true,
        title: 'Советское (до 1991)',
        rows: [
          makeRow('soviet_movies', 'Советские фильмы', 'movie', { country: soviet, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 20 }),
          makeRow('soviet_series', 'Советские сериалы', 'tv', { country: soviet, dateLte: '1991-12-31', without: tvJunk, best: true, votes: 5 }),
          makeRow('soviet_cartoons_movie', 'Советские мультфильмы', 'movie', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 10 }),
          makeRow('soviet_cartoons_tv', 'Советские мультсериалы', 'tv', { country: soviet, genres: GENRE.ANIMATION, dateLte: '1991-12-31', best: true, votes: 3 }),
          makeRow('soviet_kids', 'Советские детские фильмы', 'movie', { country: soviet, genres: GENRE.FAMILY, dateLte: '1991-12-31', without: movieJunk, best: true, votes: 10 })
        ]
      },
      {
        id: 'ru_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Фильмы по жанрам',
        rows: genres.movieRows
      },
      {
        id: 'ru_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Сериалы по жанрам',
        rows: genres.tvRows
      }
    ];

    return cachedRuBlocks;
  }

  function getWorldBlocksConfig() {
    var today = ensureDayCache();
    if (cachedWorldBlocks) return cachedWorldBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2000 = '2000-01-01';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    var genres = buildUnifiedGenreRows({
      prefix: 'w',
      world: true,
      today: today,
      recent: recentFrom3Y,
      bestFrom: y2000,
      mVotesNew: 40,
      mNarrowVotesNew: 25,
      mVotesBest: 250,
      mNarrowVotesBest: 150,
      tvVotesNew: 20,
      tvNarrowVotesNew: 15,
      tvVotesBest: 100
    });

    cachedWorldBlocks = [
      {
        id: 'w_main_cinema',
        group: 'main',
        title: 'Кино и сериалы (Новые и лучшие)',
        rows: [
          makeRow('w_new_movies', 'Новое кино', 'movie', { world: true, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 50 }),
          makeRow('w_best_movies', 'Лучшее кино', 'movie', { world: true, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 400 }),
          makeRow('w_new_series', 'Новые сериалы', 'tv', { world: true, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 25 }),
          makeRow('w_best_series', 'Лучшие сериалы', 'tv', { world: true, dateGte: y2000, dateLte: today, without: tvJunk, best: true, votes: 150 }),
          makeRow('w_miniseries', 'Мини-сериалы (завершённые)', 'tv', { world: true, dateGte: y2000, dateLte: today, without: tvJunk, extra: 'with_type=2&with_status=3', best: true, votes: 40 }),
          makeRow('w_upcoming_movies', 'Скоро выйдет (мировое кино)', 'movie', { world: true, dateGte: formatDateOffset(1), dateLte: formatDateOffset(90), without: movieJunk, sortBy: 'popularity.desc' })
        ]
      },
      {
        id: 'w_main_cartoons',
        group: 'main',
        title: 'Мультфильмы и мультсериалы',
        rows: [
          makeRow('w_new_cartoons_m', 'Новые мультфильмы', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 30 }),
          makeRow('w_best_cartoons_m', 'Лучшие мультфильмы', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 200 }),
          makeRow('w_new_cartoons_tv', 'Новые мультсериалы', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, votes: 15 }),
          makeRow('w_best_cartoons_tv', 'Лучшие мультсериалы', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: y2000, dateLte: today, best: true, votes: 100 })
        ]
      },
      {
        id: 'w_classic',
        group: 'classic',
        inMain: true,
        title: 'Мировая классика (1960–1999)',
        rows: [
          makeRow('w_classic_movies', 'Классика кино (1960–1999)', 'movie', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: movieJunk, best: true, votes: 300 }),
          makeRow('w_classic_series', 'Классические сериалы (1960–1999)', 'tv', { world: true, dateGte: '1960-01-01', dateLte: '1999-12-31', without: tvJunk, best: true, votes: 50 }),
          makeRow('w_classic_cartoons', 'Классические мультфильмы (1960–1999)', 'movie', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: '1960-01-01', dateLte: '1999-12-31', best: true, votes: 150 }),
          makeRow('w_classic_cartoons_tv', 'Классические мультсериалы (1960–1999)', 'tv', { world: true, isAnimation: true, genres: GENRE.ANIMATION, dateGte: '1960-01-01', dateLte: '1999-12-31', best: true, votes: 50 })
        ]
      },
      {
        id: 'w_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Фильмы по жанрам',
        rows: genres.movieRows
      },
      {
        id: 'w_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Сериалы по жанрам',
        rows: genres.tvRows
      }
    ];

    return cachedWorldBlocks;
  }

  function getTrBlocksConfig() {
    var today = ensureDayCache();
    if (cachedTrBlocks) return cachedTrBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2005 = '2005-01-01';
    var trCountry = 'with_origin_country=TR&with_original_language=tr';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    function trRow(id, title, media, opts) {
      opts.country = trCountry;
      opts.requireRuLoc = true;
      return makeRow(id, title, media, opts);
    }

    function trTvPair(id, label, genres, votesNew, votesBest) {
      return [
        trRow('tr_tv_' + id, 'Новые сериалы: ' + label, 'tv', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: votesNew || 2
        }),
        trRow('tr_tv_' + id + '_best', 'Лучшие сериалы: ' + label, 'tv', {
          genres: genres, dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: votesBest || 10
        })
      ];
    }

    function trMoviePair(id, label, genres, votesNew, votesBest) {
      return [
        trRow('tr_m_' + id, 'Новые фильмы: ' + label, 'movie', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: votesNew || 3
        }),
        trRow('tr_m_' + id + '_best', 'Лучшие фильмы: ' + label, 'movie', {
          genres: genres, dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: votesBest || 15
        })
      ];
    }

    var trTvGenreRows = []
      .concat(trTvPair('romcom', 'Романтические комедии', GENRE.COMEDY, 2, 10))
      .concat(trTvPair('drama', 'Мелодрамы и драмы', GENRE.DRAMA + '%7C' + GENRE.SOAP, 2, 12))
      .concat(trTvPair('family', 'Семейные саги', GENRE.FAMILY, 1, 5))
      .concat(trTvPair('history', 'Исторические и костюмированные', GENRE.TV_WAR_POLITICS, 1, 5))
      .concat(trTvPair('detective', 'Детективы и интриги', GENRE.MYSTERY + '%7C' + GENRE.CRIME, 2, 10));

    var trMovieGenreRows = []
      .concat(trMoviePair('melo', 'Мелодрамы', GENRE.MELODRAMA, 3, 15))
      .concat(trMoviePair('drama', 'Драмы', GENRE.DRAMA, 3, 20))
      .concat(trMoviePair('comedy', 'Комедии', GENRE.COMEDY, 3, 15))
      .concat(trMoviePair('family', 'Семейные и детские', GENRE.FAMILY, 2, 10))
      .concat(trMoviePair('detective', 'Детективы и триллеры', GENRE.MYSTERY + '%7C' + GENRE.THRILLER, 2, 10));

    cachedTrBlocks = [
      {
        id: 'tr_series_main',
        group: 'main',
        title: 'Турецкие сериалы',
        rows: [
          trRow('tr_new_series', 'Новые турецкие сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 3 }),
          trRow('tr_best_series', 'Лучшие турецкие сериалы', 'tv', { dateGte: y2005, dateLte: today, without: tvJunk, best: true, votes: 15 })
        ]
      },
      {
        id: 'tr_movies_main',
        group: 'main',
        title: 'Турецкие фильмы',
        rows: [
          trRow('tr_new_movies', 'Новые турецкие фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 3 }),
          trRow('tr_best_movies', 'Лучшие турецкие фильмы', 'movie', { dateGte: y2005, dateLte: today, without: movieJunk, best: true, votes: 20 })
        ]
      },
      {
        id: 'tr_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Турецкие сериалы по жанрам',
        rows: trTvGenreRows
      },
      {
        id: 'tr_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Турецкие фильмы по жанрам',
        rows: trMovieGenreRows
      }
    ];

    return cachedTrBlocks;
  }

  function getKrBlocksConfig() {
    var today = ensureDayCache();
    if (cachedKrBlocks) return cachedKrBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2000 = '2000-01-01';
    var krCountry = 'with_origin_country=KR&with_original_language=ko';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    function krRow(id, title, media, opts) {
      opts.country = krCountry;
      opts.requireRuLoc = true;
      return makeRow(id, title, media, opts);
    }

    var genres = buildUnifiedGenreRows({
      prefix: 'kr',
      world: false,
      country: krCountry,
      requireRuLoc: true,
      today: today,
      recent: recentFrom3Y,
      bestFrom: y2000,
      mVotesNew: 3,
      mNarrowVotesNew: 1,
      mVotesBest: 30,
      tvVotesNew: 2,
      tvNarrowVotesNew: 1,
      tvVotesBest: 15
    });

    cachedKrBlocks = [
      {
        id: 'kr_series_main',
        group: 'main',
        title: 'Корейские сериалы',
        rows: [
          krRow('kr_new_series', 'Новые корейские сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 5 }),
          krRow('kr_best_series', 'Лучшие корейские сериалы', 'tv', { dateGte: y2000, dateLte: today, without: tvJunk, best: true, votes: 25 })
        ]
      },
      {
        id: 'kr_movies_main',
        group: 'main',
        title: 'Корейские фильмы',
        rows: [
          krRow('kr_new_movies', 'Новые корейские фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 5 }),
          krRow('kr_best_movies', 'Лучшие корейские фильмы', 'movie', { dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 40 })
        ]
      },
      {
        id: 'kr_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Корейские фильмы по жанрам',
        rows: genres.movieRows
      },
      {
        id: 'kr_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Корейские сериалы по жанрам',
        rows: genres.tvRows
      }
    ];

    return cachedKrBlocks;
  }

  function getInBlocksConfig() {
    var today = ensureDayCache();
    if (cachedInBlocks) return cachedInBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2000 = '2000-01-01';
    var y2005 = '2005-01-01';
    var y2010 = '2010-01-01';
    var y2015 = '2015-01-01';
    var inAll = 'with_origin_country=IN&with_original_language=hi|te|ta|ml|kn';
    var inHindi = 'with_origin_country=IN&with_original_language=hi';
    var inSouth = 'with_origin_country=IN&with_original_language=te|ta|ml|kn';
    var tvJunk = '99,10763,10764,10767,' + GENRE.ANIMATION;
    var movieJunk = '99,' + GENRE.ANIMATION;

    function inRow(id, title, media, opts) {
      opts.country = opts.country || inAll;
      opts.requireRuLoc = true;
      return makeRow(id, title, media, opts);
    }

    var movieGenreDefs = [
      { key: 'action', name: 'Боевики и масала-экшен', genres: String(GENRE.ACTION) },
      { key: 'romance', name: 'Мелодрамы и романтика', genres: String(GENRE.MELODRAMA) },
      { key: 'thriller', name: 'Триллеры и детективы', genres: GENRE.THRILLER + '%7C' + GENRE.MYSTERY },
      { key: 'crime', name: 'Криминальные драмы', genres: String(GENRE.CRIME) },
      { key: 'comedy', name: 'Комедии и семейное кино', genres: GENRE.COMEDY + '%7C' + GENRE.FAMILY },
      { key: 'history', name: 'Исторические эпосы и военные драмы', genres: GENRE.HISTORY + '%7C' + GENRE.WAR },
      { key: 'music', name: 'Музыкальные фильмы', genres: String(GENRE.MUSIC) },
      { key: 'scifi', name: 'Фантастика, фэнтези и мистика', genres: GENRE.SCIFI + '%7C' + GENRE.FANTASY + '%7C' + GENRE.HORROR }
    ];

    var movieGenreRows = [];
    for (var i = 0; i < movieGenreDefs.length; i++) {
      var g = movieGenreDefs[i];
      movieGenreRows.push(inRow('in_m_' + g.key + '_new', g.name + ' — новинки', 'movie', {
        dateGte: recentFrom3Y, dateLte: today, genres: g.genres, without: movieJunk, votes: 2
      }));
      movieGenreRows.push(inRow('in_m_' + g.key + '_best', g.name + ' — лучшее', 'movie', {
        dateGte: y2000, dateLte: today, genres: g.genres, without: movieJunk, best: true, votes: 15
      }));
    }

    cachedInBlocks = [
      {
        id: 'in_movies_main',
        group: 'main',
        title: 'Индийские фильмы',
        rows: [
          inRow('in_new_movies', 'Новые индийские фильмы', 'movie', { dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 5 }),
          inRow('in_best_movies', 'Лучшие индийские фильмы', 'movie', { dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 35 }),
          inRow('in_south_blockbusters', 'Южноиндийские блокбастеры', 'movie', { country: inSouth, dateGte: y2010, dateLte: today, genres: GENRE.ACTION + '%7C' + GENRE.ADVENTURE + '%7C' + GENRE.THRILLER, without: movieJunk, best: true, votes: 18 }),
          inRow('in_main_thrillers', 'Индийские триллеры и детективы', 'movie', { dateGte: y2005, dateLte: today, genres: GENRE.THRILLER + '%7C' + GENRE.MYSTERY, without: movieJunk, best: true, votes: 18 }),
          inRow('in_classic_movies', 'Классика индийского кино (до 2000 г.)', 'movie', { dateGte: '1950-01-01', dateLte: '1999-12-31', without: movieJunk, best: true, votes: 12 })
        ]
      },
      {
        id: 'in_series_main',
        group: 'main',
        title: 'Индийские сериалы',
        rows: [
          inRow('in_best_series', 'Лучшие индийские сериалы', 'tv', { dateGte: y2015, dateLte: today, without: tvJunk, best: true, votes: 10 })
        ]
      },
      {
        id: 'in_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Индийские фильмы по жанрам',
        rows: movieGenreRows
      },
      {
        id: 'in_regions_block',
        group: 'regions',
        title: 'Болливуд и Южная Индия',
        rows: [
          inRow('in_bollywood_new', 'Болливуд (хинди) — новинки', 'movie', { country: inHindi, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 3 }),
          inRow('in_bollywood_best', 'Болливуд (хинди) — лучшее', 'movie', { country: inHindi, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 30 }),
          inRow('in_south_new', 'Южная Индия (телугу, тамильский, малаялам, каннада) — новинки', 'movie', { country: inSouth, dateGte: recentFrom3Y, dateLte: today, without: movieJunk, votes: 3 }),
          inRow('in_south_best', 'Южная Индия — лучшее', 'movie', { country: inSouth, dateGte: y2000, dateLte: today, without: movieJunk, best: true, votes: 25 })
        ]
      },
      {
        id: 'in_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Индийские сериалы',
        rows: [
          inRow('in_new_series', 'Новые индийские сериалы', 'tv', { dateGte: recentFrom3Y, dateLte: today, without: tvJunk, votes: 2 }),
          inRow('in_tv_best_all', 'Лучшие индийские сериалы', 'tv', { dateGte: y2015, dateLte: today, without: tvJunk, best: true, votes: 10 }),
          inRow('in_tv_crime', 'Криминал и триллеры (индийские сериалы)', 'tv', { dateGte: y2015, dateLte: today, genres: GENRE.CRIME + '%7C' + GENRE.MYSTERY, without: tvJunk, best: true, votes: 5 }),
          inRow('in_tv_drama', 'Драмы и мелодрамы (индийские сериалы)', 'tv', { dateGte: y2015, dateLte: today, genres: String(GENRE.DRAMA), without: tvJunk, best: true, votes: 5 }),
          inRow('in_tv_comedy', 'Комедии (индийские сериалы)', 'tv', { dateGte: y2015, dateLte: today, genres: String(GENRE.COMEDY), without: tvJunk, best: true, votes: 5 })
        ]
      }
    ];

    return cachedInBlocks;
  }

  function getAnimeBlocksConfig() {
    var today = ensureDayCache();
    if (cachedAnimeBlocks) return cachedAnimeBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2000 = '2000-01-01';
    var y1985 = '1985-01-01';
    var jpCountry = 'with_origin_country=JP&with_original_language=ja';
    // Исключаем боевики, криминал, ужасы, войну и ток-шоу
    var animeTvWithout = '10759,80,27,10768,99,10763,10764,10767';
    var animeMovieWithout = '28,53,80,27,10752,99';

    function animeRow(id, title, media, opts) {
      opts.country = jpCountry;
      opts.requireRuLoc = true;
      if (!opts.subFilter) opts.subFilter = 'anime_girls';
      return makeRow(id, title, media, opts);
    }

    function animeTvPair(id, label, genres, votesNew, votesBest, subFilter) {
      return [
        animeRow('anime_tv_' + id, 'Новые аниме-сериалы: ' + label, 'tv', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today,
          without: animeTvWithout, votes: votesNew !== undefined ? votesNew : 1, subFilter: subFilter || 'anime_girls'
        }),
        animeRow('anime_tv_' + id + '_best', 'Лучшие аниме-сериалы: ' + label, 'tv', {
          genres: genres, dateGte: y2000, dateLte: today,
          without: animeTvWithout, best: true, votes: votesBest !== undefined ? votesBest : 10, subFilter: subFilter || 'anime_girls'
        })
      ];
    }

    function animeMoviePair(id, label, genres, votesNew, votesBest) {
      return [
        animeRow('anime_m_' + id, 'Новые аниме-фильмы: ' + label, 'movie', {
          genres: genres, dateGte: recentFrom3Y, dateLte: today,
          without: animeMovieWithout, votes: votesNew !== undefined ? votesNew : 1
        }),
        animeRow('anime_m_' + id + '_best', 'Лучшие аниме-фильмы: ' + label, 'movie', {
          genres: genres, dateGte: y1985, dateLte: today,
          without: animeMovieWithout, best: true, votes: votesBest !== undefined ? votesBest : 15
        })
      ];
    }

    var animeTvGenreRows = []
      .concat(animeTvPair('romcom', 'Романтические комедии', GENRE.ANIMATION + ',' + GENRE.COMEDY + ',' + GENRE.DRAMA, 1, 8))
      .concat(animeTvPair('drama', 'Мелодрамы и драмы', GENRE.ANIMATION + ',' + GENRE.DRAMA, 1, 10))
      .concat(animeTvPair('fantasy', 'Фэнтези и магия', GENRE.ANIMATION + ',' + GENRE.TV_SCIFI_FANTASY, 1, 10, 'anime_girls_fantasy'))
      .concat(animeTvPair('comedy', 'Комедии и повседневность', GENRE.ANIMATION + ',' + GENRE.COMEDY, 1, 10))
      .concat(animeTvPair('family', 'Семейные и добрые', GENRE.ANIMATION + ',' + GENRE.FAMILY, 1, 5));

    var animeMovieGenreRows = []
      .concat(animeMoviePair('melo', 'Романтика и мелодрамы', GENRE.ANIMATION + ',' + GENRE.MELODRAMA, 1, 10))
      .concat(animeMoviePair('fantasy', 'Фэнтези и сказки', GENRE.ANIMATION + ',' + GENRE.FANTASY, 1, 15))
      .concat(animeMoviePair('drama', 'Трогательные драмы', GENRE.ANIMATION + ',' + GENRE.DRAMA, 1, 15))
      .concat(animeMoviePair('comedy', 'Лёгкие комедии', GENRE.ANIMATION + ',' + GENRE.COMEDY, 1, 10))
      .concat(animeMoviePair('family', 'Семейные и добрые', GENRE.ANIMATION + ',' + GENRE.FAMILY, 1, 10));

    cachedAnimeBlocks = [
      {
        id: 'anime_rom_main',
        group: 'main',
        title: 'Романтические аниме-сериалы',
        rows: [
          animeRow('anime_new_rom_series', 'Новые романтические аниме-сериалы', 'tv', {
            genres: GENRE.ANIMATION + ',' + GENRE.DRAMA, dateGte: recentFrom3Y, dateLte: today, without: animeTvWithout, votes: 1
          }),
          animeRow('anime_best_rom_series', 'Лучшие романтические аниме-сериалы', 'tv', {
            genres: GENRE.ANIMATION + ',' + GENRE.DRAMA, dateGte: y2000, dateLte: today, without: animeTvWithout, best: true, votes: 15
          })
        ]
      },
      {
        id: 'anime_cozy_main',
        group: 'main',
        title: 'Добрые и повседневные аниме-сериалы',
        rows: [
          animeRow('anime_new_cozy_series', 'Новые добрые и повседневные аниме-сериалы', 'tv', {
            genres: GENRE.ANIMATION + ',' + GENRE.COMEDY, dateGte: recentFrom3Y, dateLte: today, without: animeTvWithout, votes: 1
          }),
          animeRow('anime_best_cozy_series', 'Лучшие добрые и повседневные аниме-сериалы', 'tv', {
            genres: GENRE.ANIMATION + ',' + GENRE.COMEDY, dateGte: y2000, dateLte: today, without: animeTvWithout, best: true, votes: 15
          })
        ]
      },
      {
        id: 'anime_movies_main',
        group: 'main',
        title: 'Аниме-фильмы (романтика, сказки, классика)',
        rows: [
          animeRow('anime_new_movies', 'Новые аниме-фильмы', 'movie', {
            genres: GENRE.ANIMATION, dateGte: recentFrom3Y, dateLte: today, without: animeMovieWithout, votes: 1
          }),
          animeRow('anime_best_movies', 'Лучшие аниме-фильмы', 'movie', {
            genres: GENRE.ANIMATION, dateGte: y1985, dateLte: today, without: animeMovieWithout, best: true, votes: 20
          })
        ]
      },
      {
        id: 'anime_genres_tv',
        group: 'tv',
        isGenreBlock: true,
        title: 'Аниме-сериалы по жанрам',
        rows: animeTvGenreRows
      },
      {
        id: 'anime_genres_movie',
        group: 'movies',
        isGenreBlock: true,
        title: 'Аниме-фильмы по жанрам',
        rows: animeMovieGenreRows
      }
    ];

    return cachedAnimeBlocks;
  }

  function getShowsBlocksConfig() {
    var today = ensureDayCache();
    if (cachedShowsBlocks) return cachedShowsBlocks;

    var recentFrom3Y = getRecent3Y();
    var y2005 = '2005-01-01';
    var ruCountry = 'with_origin_country=RU&with_original_language=ru';
    var showsWithout = '16,10763';
    var showsAllGenres = '10764%7C10767';
    var humorWithout = '16,10763,18,10766,80,27,10759,10765';

    // Для российских шоу в TMDB vote_count часто равен 0, поэтому не ставим vote_count.gte,
    // а для «Лучших» сортируем по popularity.desc — так ряды быстро и надёжно наполняются.
    function showRow(id, title, opts) {
      opts.country = ruCountry;
      if (!opts.without) opts.without = showsWithout;
      if (opts.best && !opts.sortBy) opts.sortBy = 'popularity.desc';
      return makeRow(id, title, 'tv', opts);
    }

    var rNewAll = showRow('shows_new_all', 'Новые ТВ- и онлайн-шоу', {
      genres: showsAllGenres, dateGte: recentFrom3Y, dateLte: today
    });
    var rBestAll = showRow('shows_best_all', 'Лучшие ТВ- и онлайн-шоу', {
      genres: showsAllGenres, dateGte: y2005, dateLte: today, best: true
    });
    var rNewHumor = showRow('shows_new_humor', 'Новые юмористические шоу и стендап', {
      genres: String(GENRE.COMEDY), without: humorWithout, dateGte: recentFrom3Y, dateLte: today, subFilter: 'shows_humor'
    });
    var rBestHumor = showRow('shows_best_humor', 'Лучшие юмористические шоу и стендап', {
      genres: String(GENRE.COMEDY), without: humorWithout, dateGte: y2005, dateLte: today, best: true, subFilter: 'shows_humor'
    });
    var rNewEnt = showRow('shows_new_ent', 'Новые развлекательные, танцевальные и музыкальные шоу', {
      genres: showsAllGenres, dateGte: recentFrom3Y, dateLte: today, subFilter: 'shows_entertainment'
    });
    var rBestEnt = showRow('shows_best_ent', 'Лучшие развлекательные, танцевальные и музыкальные шоу', {
      genres: showsAllGenres, dateGte: y2005, dateLte: today, best: true, subFilter: 'shows_entertainment'
    });
    var rNewQuiz = showRow('shows_new_quiz', 'Новые интеллектуальные шоу и телеигры', {
      genres: showsAllGenres, dateGte: recentFrom3Y, dateLte: today, subFilter: 'shows_quiz'
    });
    var rBestQuiz = showRow('shows_best_quiz', 'Лучшие интеллектуальные шоу и телеигры', {
      genres: showsAllGenres, dateGte: '1990-01-01', dateLte: today, best: true, subFilter: 'shows_quiz'
    });
    var rNewReality = showRow('shows_new_reality', 'Новые реалити-шоу', {
      genres: '10764', dateGte: recentFrom3Y, dateLte: today
    });
    var rBestReality = showRow('shows_best_reality', 'Лучшие реалити-шоу', {
      genres: '10764', dateGte: y2005, dateLte: today, best: true
    });

    var genreRows = [
      rNewHumor, rBestHumor,
      rNewEnt, rBestEnt,
      rNewQuiz, rBestQuiz,
      rNewReality, rBestReality,
      showRow('shows_g_talk', 'Новые шоу: Ток-шоу, интервью и онлайн-проекты', {
        genres: '10767', dateGte: recentFrom3Y, dateLte: today
      }),
      showRow('shows_g_talk_best', 'Лучшие шоу: Ток-шоу, интервью и онлайн-проекты', {
        genres: '10767', dateGte: y2005, dateLte: today, best: true
      }),
      showRow('shows_g_doc', 'Новые шоу: Документальные, тревел и расследования', {
        genres: '99', dateGte: recentFrom3Y, dateLte: today
      }),
      showRow('shows_g_doc_best', 'Лучшие шоу: Документальные, тревел и расследования', {
        genres: '99', dateGte: y2005, dateLte: today, best: true
      }),
      showRow('shows_g_classic', 'Культовые и классические шоу (до 2015)', {
        genres: showsAllGenres, dateLte: '2015-12-31', best: true
      })
    ];

    cachedShowsBlocks = [
      { id: 'shows_main_all', group: 'main', title: 'ТВ- и онлайн-шоу (Новые и лучшие)', rows: [rNewAll, rBestAll] },
      { id: 'shows_main_humor', group: 'main', title: 'Юмористические шоу и стендап', rows: [rNewHumor, rBestHumor] },
      { id: 'shows_main_ent', group: 'main', title: 'Развлекательные, танцевальные и музыкальные', rows: [rNewEnt, rBestEnt] },
      { id: 'shows_main_quiz', group: 'main', title: 'Интеллектуальные шоу и телеигры', rows: [rNewQuiz, rBestQuiz] },
      { id: 'shows_main_reality', group: 'main', title: 'Реалити-шоу', rows: [rNewReality, rBestReality] },
      { id: 'shows_genres_block', group: 'genres', isGenreBlock: true, title: 'ТВ-шоу по направлениям', rows: genreRows }
    ];

    return cachedShowsBlocks;
  }

  function getBlocksForScope(scope) {
    if (scope === 'world') return getWorldBlocksConfig();
    if (scope === 'tr') return getTrBlocksConfig();
    if (scope === 'kr') return getKrBlocksConfig();
    if (scope === 'in') return getInBlocksConfig();
    if (scope === 'anime') return getAnimeBlocksConfig();
    if (scope === 'shows') return getShowsBlocksConfig();
    return getRuBlocksConfig();
  }

  function getAllBlocksFlat() {
    ensureDayCache();
    if (cachedAllBlocksFlat) return cachedAllBlocksFlat;
    cachedAllBlocksFlat = getRuBlocksConfig()
      .concat(getWorldBlocksConfig())
      .concat(getTrBlocksConfig())
      .concat(getKrBlocksConfig())
      .concat(getInBlocksConfig())
      .concat(getAnimeBlocksConfig())
      .concat(getShowsBlocksConfig());
    return cachedAllBlocksFlat;
  }

  // --- Реестр всех рядов и раздел «Комбинация» ---

  function getTagForBlock(scope, block) {
    if (scope === 'world') return '[Мир]';
    if (scope === 'tr') return '[Турция]';
    if (scope === 'kr') return '[Корея]';
    if (scope === 'in') return '[Индия]';
    if (scope === 'anime') return '[Аниме]';
    if (scope === 'shows') return '[ТВ-шоу]';
    if (block && block.id === 'ru_soviet') return '[СССР]';
    return '[Наше]';
  }

  function buildLabeledTitle(title, tag) {
    if (!tag) return title;
    if (tag === '[СССР]' && /советск/i.test(title)) return title;
    if (tag === '[Турция]' && /турецк/i.test(title)) return title;
    if (tag === '[Корея]' && /корейск/i.test(title)) return title;
    if (tag === '[Индия]' && /индийск|болливуд|южноинд|южная индия/i.test(title)) return title;
    if (tag === '[Аниме]' && /аниме/i.test(title)) return title;
    if (tag === '[ТВ-шоу]' && /шоу|телеигр/i.test(title)) return title;
    return title + ' ' + tag;
  }

  function getAllRowsIndex() {
    ensureDayCache();
    if (cachedRowsIndex) return cachedRowsIndex;
    var map = {};
    var scopes = ['ru', 'world', 'tr', 'kr', 'in', 'anime', 'shows'];
    for (var s = 0; s < scopes.length; s++) {
      var scope = scopes[s];
      var blocks = getBlocksForScope(scope);
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        var tag = getTagForBlock(scope, block);
        for (var j = 0; j < block.rows.length; j++) {
          var row = block.rows[j];
          if (!map[row.id]) {
            map[row.id] = {
              row: row,
              tag: tag,
              labeledTitle: buildLabeledTitle(row.title, tag),
              blockTitle: block.title,
              scope: scope
            };
          }
        }
      }
    }
    cachedRowsIndex = map;
    return map;
  }


    return {
      makeRow: makeRow,
      ensureDayCache: ensureDayCache,
      getAnimeActionRows: getAnimeActionRows,
      ensureBlocksLoadedForMeta: ensureBlocksLoadedForMeta,
      buildUnifiedGenreRows: buildUnifiedGenreRows,
      getRuBlocksConfig: getRuBlocksConfig,
      getWorldBlocksConfig: getWorldBlocksConfig,
      getTrBlocksConfig: getTrBlocksConfig,
      getKrBlocksConfig: getKrBlocksConfig,
      getInBlocksConfig: getInBlocksConfig,
      getAnimeBlocksConfig: getAnimeBlocksConfig,
      getShowsBlocksConfig: getShowsBlocksConfig,
      getBlocksForScope: getBlocksForScope,
      getAllBlocksFlat: getAllBlocksFlat,
      getTagForBlock: getTagForBlock,
      buildLabeledTitle: buildLabeledTitle,
      getAllRowsIndex: getAllRowsIndex
    };
  }

  // --- Pure TMDB filters & sub-filters ---
  function isRussianItem(item) {
    if (!item) return false;
    if (item.original_language === 'ru') return true;
    if (Array.isArray(item.origin_country)) {
      if (item.origin_country.indexOf('RU') !== -1 || item.origin_country.indexOf('SU') !== -1) {
        return true;
      }
    }
    return false;
  }

  function isTurkishItem(item) {
    if (!item) return false;
    if (item.original_language === 'tr') return true;
    if (Array.isArray(item.origin_country) && item.origin_country.indexOf('TR') !== -1) {
      return true;
    }
    return false;
  }

  function isKoreanItem(item) {
    if (!item) return false;
    if (item.original_language === 'ko') return true;
    if (Array.isArray(item.origin_country) && item.origin_country.indexOf('KR') !== -1) {
      return true;
    }
    return false;
  }

  function hasCyrillic(str) {
    return typeof str === 'string' && /[а-яё]/i.test(str);
  }

  function hasValidRuTitle(item) {
    if (!item || typeof item !== 'object') return false;
    var title = String(item.title || item.name || '').trim();
    if (!title) return false;
    if (hasCyrillic(title)) return true;
    // Исключение (Вариант А): чисто цифровые/знаковые названия («1899», «9-1-1») допускаются только при русском описании
    if (/^[\d\s:\-–—.,!?№+/#()]+$/.test(title) && hasCyrillic(item.overview || '')) {
      return true;
    }
    return false;
  }

  function scoreSciFiFantasy(item) {
    var text = [
      item.title || '',
      item.name || '',
      item.original_title || '',
      item.original_name || '',
      item.overview || ''
    ].join(' ');
    var sMatches = text.match(SCIFI_KEYWORDS_RE);
    var fMatches = text.match(FANTASY_KEYWORDS_RE);
    return {
      scifi: sMatches ? sMatches.length : 0,
      fantasy: fMatches ? fMatches.length : 0
    };
  }

  function getItemSearchText(item) {
    return [
      item.title || '',
      item.name || '',
      item.original_title || '',
      item.original_name || '',
      item.overview || ''
    ].join(' ');
  }

  function isSafeGirlsAnime(item) {
    if (!item || item.adult) return false;
    var text = getItemSearchText(item);
    return !ANIME_GIRLS_BLOCK_RE.test(text);
  }

  function applySubFilter(items, subFilter) {
    if (!subFilter || !items.length) return items;

    if (subFilter === 'anime_girls') {
      return items.filter(isSafeGirlsAnime);
    }

    if (subFilter === 'anime_girls_fantasy') {
      var safeItems = items.filter(isSafeGirlsAnime);
      return applySubFilter(safeItems, 'fantasy');
    }

    if (subFilter === 'shows_humor') {
      return items.filter(function (item) {
        if (!item) return false;
        var text = getItemSearchText(item);
        if (SHOWS_HUMOR_RE.test(text)) return true;
        var g = Array.isArray(item.genre_ids) ? item.genre_ids : [];
        return g.indexOf(GENRE.COMEDY) !== -1 && (g.indexOf(10764) !== -1 || g.indexOf(10767) !== -1);
      });
    }

    if (subFilter === 'shows_entertainment') {
      return items.filter(function (item) {
        if (!item) return false;
        return SHOWS_ENTERTAINMENT_RE.test(getItemSearchText(item));
      });
    }

    if (subFilter === 'shows_quiz') {
      return items.filter(function (item) {
        if (!item) return false;
        return SHOWS_QUIZ_RE.test(getItemSearchText(item));
      });
    }

    var strict = [];
    var soft = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item) continue;
      var sc = scoreSciFiFantasy(item);
      if (subFilter === 'scifi') {
        if (sc.scifi > sc.fantasy) strict.push(item);
        else if (sc.scifi >= sc.fantasy) soft.push(item);
      } else if (subFilter === 'fantasy') {
        if (sc.fantasy > sc.scifi) strict.push(item);
        else if (sc.fantasy >= sc.scifi && sc.scifi === 0) soft.push(item);
      }
    }
    if (strict.length >= 4) return strict;
    return strict.concat(soft);
  }


  // --- Pure age rating parser ---
  function parseCertificationToMinAge(certStr) {
    var s = String(certStr || '').trim().toUpperCase();
    if (!s || s === 'NR' || s === 'UNRATED' || s === 'NOT RATED' || s === 'N/A' || s === 'NONE') return -1;
    // Явные текстовые рейтинги (US, GB, EU, TV)
    if (s === 'G' || s === 'U' || s === 'AL' || s === 'TP' || s === 'ALL' || s === 'L' || s === 'TV-Y' || s === 'TV-G') return 0;
    if (s === 'PG' || s === 'TV-PG' || s === 'TV-Y7' || s === 'TV-Y7-FV') return 6;
    if (s === 'PG-13' || s === '12A') return 12;
    if (s === 'TV-14') return 14;
    if (s === 'R' || s === 'MA15+' || s === 'M18') return 17;
    if (s === 'NC-17' || s === 'TV-MA' || s === 'X' || s === 'R18+' || s === '18R') return 18;
    // Числовые рейтинги: 0+, 6+, 12+, 14+, 16+, 17+, 18+, FSK 12, M/16 и т.д.
    var m = s.match(/(?:^|\D)(\d{1,2})\+?$/);
    if (m) {
      var n = parseInt(m[1], 10);
      if (!isNaN(n) && n >= 0 && n <= 21) return n;
    }
    return -1;
  }

  function extractMinAgeFromTmdbRatings(payload, isTv) {
    if (!payload || !Array.isArray(payload.results)) return -1;
    var ruAge = -1;
    var fallbackMax = -1;
    var priorityCountries = { US: 1, GB: 1, DE: 1, FR: 1, CA: 1, AU: 1, UA: 1, KZ: 1, BY: 1 };
    var anyMax = -1;

    for (var i = 0; i < payload.results.length; i++) {
      var entry = payload.results[i];
      if (!entry) continue;
      var iso = String(entry.iso_3166_1 || '').toUpperCase();
      var ages = [];
      if (isTv) {
        var aTv = parseCertificationToMinAge(entry.rating);
        if (aTv >= 0) ages.push(aTv);
      } else if (Array.isArray(entry.release_dates)) {
        for (var j = 0; j < entry.release_dates.length; j++) {
          var rd = entry.release_dates[j];
          var aMv = parseCertificationToMinAge(rd && rd.certification);
          if (aMv >= 0) ages.push(aMv);
        }
      }
      if (!ages.length) continue;
      var localMax = Math.max.apply(null, ages);
      if (iso === 'RU') {
        if (localMax > ruAge) ruAge = localMax;
      } else if (priorityCountries[iso]) {
        if (localMax > fallbackMax) fallbackMax = localMax;
      } else {
        if (localMax > anyMax) anyMax = localMax;
      }
    }
    if (ruAge >= 0) return ruAge;
    if (fallbackMax >= 0) return fallbackMax;
    return anyMax;
  }


  // --- Pure torrent presets, voice/episode parsers & scorer ---
  var BEST_TORRENT_PRESETS = [
    {
      id: 'optimal_1080',
      name: 'Оптимальный 1080p (по умолчанию)',
      desc: '1080p · макс. битрейт · рус. озвучка · без DV и экранок',
      cfg: { resolution: '1080', maxBitrate: 0, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'any', excludeCam: true, minSeeders: 5 }
    },
    {
      id: 'mobile_eco',
      name: 'Мобильный / Эконом',
      desc: '1080p · до 6 Мбит/с · рус. озвучка · без HDR/DV',
      cfg: { resolution: '1080', maxBitrate: 6, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'exclude', excludeCam: true, minSeeders: 5 }
    },
    {
      id: 'cinema_4k_hdr',
      name: 'Кинотеатр 4K (SDR + HDR, без DV)',
      desc: '2160p · макс. битрейт · SDR и HDR10 · строго без Dolby Vision',
      cfg: { resolution: '2160', maxBitrate: 0, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'any', excludeCam: true, minSeeders: 5 }
    },
    {
      id: 'cinema_4k_dv',
      name: 'Кинотеатр 4K (Dolby Vision)',
      desc: '2160p · макс. битрейт · приоритет Dolby Vision + HDR',
      cfg: { resolution: '2160', maxBitrate: 0, rusAudio: 'required', dvMode: 'prefer', hdrMode: 'prefer', excludeCam: true, minSeeders: 5 }
    },
    {
      id: 'fast_720',
      name: 'Быстрый старт 720p',
      desc: '720p · до 5 Мбит/с · для слабого интернета',
      cfg: { resolution: '720', maxBitrate: 5, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'exclude', excludeCam: true, minSeeders: 5 }
    },
    {
      id: 'lite_sd',
      name: 'Супер-эконом SD / 480p',
      desc: '480p / WEB-DLRip / BDRip / DVDRip · до 2.5 Мбит/с (~1.4 ГБ) · для мобильного интернета',
      cfg: { resolution: '480', maxBitrate: 2.5, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'exclude', excludeCam: true, minSeeders: 3 }
    },
    {
      id: 'max_seeders',
      name: 'Максимум раздающих (сидов)',
      desc: 'Торрент с самым большим числом сидов · рус. озвучка · без экранок',
      cfg: { resolution: 'any', maxBitrate: 0, rusAudio: 'required', dvMode: 'any', hdrMode: 'any', excludeCam: true, minSeeders: 1, sortBy: 'seeders' }
    }
  ];

  function getBestPresetById(id) {
    for (var i = 0; i < BEST_TORRENT_PRESETS.length; i++) {
      if (BEST_TORRENT_PRESETS[i].id === id) return BEST_TORRENT_PRESETS[i];
    }
    return null;
  }

  var TRAVEL_MODE_PRESETS = {
    lite_sd: {
      id: 'lite_sd',
      shortName: 'SD / 480p · макс. сидов',
      name: 'SD / 480p (минимум ГБ + макс. сидов, по умолчанию)',
      cfg: { resolution: '480', maxBitrate: 2.5, dvMode: 'exclude', hdrMode: 'exclude', priorityMode: 'seeders', sortBy: 'seeders', minSeeders: 3 }
    },
    fast_720: {
      id: 'fast_720',
      shortName: '720p · до 5 Мбит/с',
      name: '720p (до 5 Мбит/с + макс. сидов)',
      cfg: { resolution: '720', maxBitrate: 5, dvMode: 'exclude', hdrMode: 'exclude', priorityMode: 'seeders', sortBy: 'seeders', minSeeders: 3 }
    },
    mobile_eco: {
      id: 'mobile_eco',
      shortName: '1080p Эконом · до 6 Мбит/с',
      name: '1080p Эконом (до 6 Мбит/с)',
      cfg: { resolution: '1080', maxBitrate: 6, dvMode: 'exclude', hdrMode: 'exclude', priorityMode: 'seeders', sortBy: 'seeders', minSeeders: 3 }
    },
    max_seeders: {
      id: 'max_seeders',
      shortName: 'Максимум сидов',
      name: 'Максимум сидов (любое качество)',
      cfg: { resolution: 'any', maxBitrate: 0, dvMode: 'exclude', hdrMode: 'any', priorityMode: 'seeders', sortBy: 'seeders', minSeeders: 1 }
    }
  };


  function formatSizeGb(bytes) {
    var b = Number(bytes) || 0;
    if (b <= 0) return '';
    var gb = b / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(gb >= 10 ? 1 : 2) + ' ГБ';
    return Math.round(b / (1024 * 1024)) + ' МБ';
  }

  function extractTorrentVoiceStudio(itemOrTitle) {
    var raw = '';
    if (typeof itemOrTitle === 'string') {
      raw = itemOrTitle;
    } else if (itemOrTitle && typeof itemOrTitle === 'object') {
      var vArr = Array.isArray(itemOrTitle.voices) ? itemOrTitle.voices.join(' ') : '';
      raw = String(itemOrTitle.Title || itemOrTitle.title || itemOrTitle.Name || '') + ' ' + vArr;
    }
    if (!raw) return '';
    var s = raw.toLowerCase();
    if (/lostfilm|лостфильм/i.test(s)) return 'LostFilm';
    if (/hdrezka|резка/i.test(s)) return 'HDRezka';
    if (/кубик\s*в\s*кубе|kubik\s*v\s*kube|\bквк\b/i.test(s)) return 'Кубик в Кубе';
    if (/red\s*head\s*sound|\brhs\b/i.test(s)) return 'Red Head Sound';
    if (/пифагор|pifagor/i.test(s)) return 'Пифагор';
    if (/newstudio|ньюстудио/i.test(s)) return 'NewStudio';
    if (/baibako|байбако/i.test(s)) return 'BaibaKo';
    if (/alexfilm|алексфильм/i.test(s)) return 'AlexFilm';
    if (/jaskier|яскъер|яскьер/i.test(s)) return 'Jaskier';
    if (/tvshows|твшоус/i.test(s)) return 'TVShows';
    if (/coldfilm|колдфильм/i.test(s)) return 'ColdFilm';
    if (/anilibria|анилибрия/i.test(s)) return 'AniLibria';
    if (/goblin|гоблин/i.test(s)) return 'Goblin';
    if (/(дубляж|дублирован|\bдб\b|\bdub\b|лиценз|мосфильм)/i.test(s)) return 'Дубляж';
    return '';
  }


  function parseTorrentEpisodeInfo(rawTitle) {
    var tl = String(rawTitle || '').toLowerCase();
    var epFrom = 0;
    var epTo = 0;
    var epCount = 0;
    var epTotal = 0;
    var isComplete = false;
    var isPartialTail = false;
    var isSingleEp = false;
    var singleEpNum = 0;
    var hasEpInfo = false;

    // 1. Диапазон серий с общим числом: "1-8 из 8", "1-8 серии из 8", "1–8 сер. из 8", "01-08 of 08", "1-8 / 8"
    var mEpOf = tl.match(/(?:сери[ияй]\s*[:№#]?\s*)?0*(\d{1,3})\s*[-–—]\s*e?0*(\d{1,3})\s*(?:сери[ияй]|сер\.?|ep\.?|eps\.?)?\s*(?:из|of|\/)\s*0*(\d{1,3})/i);
    if (mEpOf) {
      epFrom = Number(mEpOf[1]) || 0;
      epTo = Number(mEpOf[2]) || 0;
      epTotal = Number(mEpOf[3]) || 0;
      if (epFrom > 0 && epTo >= epFrom) {
        hasEpInfo = true;
        epCount = epTo - epFrom + 1;
        isPartialTail = epFrom > 1;
        isSingleEp = epCount === 1 && epTotal > 1;
        if (isSingleEp) singleEpNum = epFrom;
        if (epFrom <= 1 && epTotal > 0 && epTo >= epTotal) isComplete = true;
      }
    }

    // 2. Диапазон серий без "из": "E01-E08", "серии 1-8", "1-8 серии"
    if (!hasEpInfo) {
      var mEpRange = tl.match(/(?:e0*(\d{1,3})\s*[-–—]\s*e?0*(\d{1,3})|сери[ияй]\s*[:№#]?\s*0*(\d{1,3})\s*[-–—]\s*0*(\d{1,3})|\b0*(\d{1,3})\s*[-–—]\s*0*(\d{1,3})\s*(?:сери[ияй]|сер\.?))/i);
      if (mEpRange) {
        epFrom = Number(mEpRange[1] || mEpRange[3] || mEpRange[5]) || 0;
        epTo = Number(mEpRange[2] || mEpRange[4] || mEpRange[6]) || 0;
        if (epFrom > 0 && epTo >= epFrom) {
          hasEpInfo = true;
          epCount = epTo - epFrom + 1;
          isPartialTail = epFrom > 1;
          isSingleEp = epCount === 1;
          if (isSingleEp) singleEpNum = epFrom;
        }
      }
    }

    // 3. Множественное число "8 серий из 8" без дефиса перед числом -> полный сезон 1..8
    if (!hasEpInfo) {
      var mPluralOf = tl.match(/(?:^|[^\d\-–—])0*(\d{1,3})\s*серий\s*(?:из|of|\/)\s*0*(\d{1,3})/i);
      if (mPluralOf) {
        var pCnt = Number(mPluralOf[1]) || 0;
        var pTot = Number(mPluralOf[2]) || 0;
        if (pCnt > 0 && pTot > 0) {
          hasEpInfo = true;
          epFrom = 1;
          epTo = pCnt;
          epTotal = pTot;
          epCount = pCnt;
          if (pCnt >= pTot) isComplete = true;
        }
      }
    }

    // 4. Одиночная русская серия "8 серия из 8" (строго без дефиса перед числом, чтобы не ломать "1-8 серии из 8")
    if (!hasEpInfo) {
      var mSingleRu = tl.match(/(?:^|[^\d\-–—])0*(\d{1,3})\s*сери[яи]\s*(?:из|of|\/)\s*0*(\d{1,3})/i);
      if (mSingleRu) {
        var sNum = Number(mSingleRu[1]) || 0;
        var sTot = Number(mSingleRu[2]) || 0;
        if (sNum > 0) {
          hasEpInfo = true;
          epFrom = sNum;
          epTo = sNum;
          epTotal = sTot;
          epCount = 1;
          isSingleEp = true;
          singleEpNum = sNum;
          isPartialTail = sNum > 1;
        }
      }
    }

    // 5. Одиночная серия вида S01E08 (без диапазона после неё)
    if (!hasEpInfo) {
      var mSingleCode = tl.match(/\bs\d{1,2}e0*(\d{1,3})\b(?![\-–—]\s*e?\d)/i);
      if (mSingleCode) {
        var cNum = Number(mSingleCode[1]) || 0;
        if (cNum > 0) {
          hasEpInfo = true;
          epFrom = cNum;
          epTo = cNum;
          epCount = 1;
          isSingleEp = true;
          singleEpNum = cNum;
          isPartialTail = cNum > 1;
        }
      }
    }

    // Текстовые маркеры полного сезона работают только если это не обрезанный хвост и не одиночная серия
    if (!isPartialTail && !isSingleEp && /(полный\s*сезон|complete|все\s*серии)/i.test(tl)) {
      isComplete = true;
    }

    return {
      epFrom: epFrom,
      epTo: epTo,
      epCount: epCount,
      epTotal: epTotal,
      isComplete: isComplete,
      isPartialTail: isPartialTail,
      isSingleEp: isSingleEp,
      singleEpNum: singleEpNum,
      hasEpInfo: hasEpInfo
    };
  }


  function detectTvFromTorrentResults(card, results) {
    if (typeof isCardTv === 'function' ? isCardTv(card) : !!(card && (card.media_type === 'tv' || card.first_air_date || card.number_of_seasons))) return true;
    if (card && Number(card.id) > 0 && Number(card.id) < 900000000) return false;
    if (!Array.isArray(results) || !results.length) return false;
    var tvHits = 0;
    var sample = Math.min(results.length, 25);
    for (var i = 0; i < sample; i++) {
      var t = String((results[i] && (results[i].Title || results[i].title)) || '');
      if (/(?:сезон|\bs0*\d{1,2}(?:e\d|\b)|сери[ияй]|\d{1,3}\s*[-–—]\s*\d{1,3}\s*(?:сери[ияй]|сер\.?)?\s*(?:из|of|\/)\s*\d{1,3})/i.test(t)) {
        tvHits++;
      }
    }
    return tvHits >= Math.max(1, Math.ceil(sample * 0.3));
  }


  function parseTorrentMeta(item, card, isTv) {
    var dynamicStopWords = arguments.length > 3 ? arguments[3] : null;
    var title = String((item && (item.Title || item.title || item.Name)) || '');
    var tl = title.toLowerCase();
    var tracker = String((item && (item.Tracker || item.tracker)) || '').toLowerCase();
    var voicesArr = Array.isArray(item && item.voices) ? item.voices.join(' ').toLowerCase() : '';
    var videoType = String((item && item.videotype) || '').toLowerCase();
    var combined = tl + ' ' + voicesArr + ' ' + videoType;

    // Разрешение (учитываем специфику русскоязычных трекеров: WEB-DLRip / BDRip ~1.4 ГБ / HDRip <=2.3 ГБ / DVDRip / 576p = SD 480p)
    var qNum = Number(item && item.quality) || 0;
    var rawBytesForRes = Number(item && (item.size || item.Size)) || 0;
    var lightRipLimit = isTv ? (2.5 * 1024 * 1024 * 1024) : (2.3 * 1024 * 1024 * 1024);
    var res = 0;
    if (qNum >= 2000 || /\b(2160p?|4k|uhd)\b/i.test(tl)) res = 2160;
    else if (qNum >= 1000 || /\b(1080[pi]?|fhd|full\s*hd)\b/i.test(tl)) res = 1080;
    else if (qNum >= 700 || /\b720p?\b/i.test(tl)) res = 720;
    else if (
      (qNum > 0 && qNum < 700) ||
      /\b(576p?|480p?|400p?|360p?|dvdrip|dvd-?rip|web-?dlrip|webdlrip|satrip|tvrip|iptvrip|bdrip-?avc)\b/i.test(tl) ||
      (/\b(hdrip|bdrip|web-?rip)\b/i.test(tl) && (!rawBytesForRes || rawBytesForRes <= lightRipLimit))
    ) res = 480;
    else if (/\bhdrip\b/i.test(tl)) res = 720;

    // Экранки
    var isCam = /\b(camrip|cam|ts|hdts|telesync|tc|telecine|screener|dvdscr|workprint|телесинк|камрип|экранка)\b/i.test(tl);
    if (!isCam && Array.isArray(dynamicStopWords) && dynamicStopWords.length) {
      var dynStops = dynamicStopWords;
      if (dynStops && dynStops.length) {
        for (var dsi = 0; dsi < dynStops.length; dsi++) {
          var sw = String(dynStops[dsi] || '').trim().toLowerCase();
          if (sw.length >= 3 && tl.indexOf(sw) !== -1) { isCam = true; break; }
        }
      }
    }

    // Слой 1: Усиленный детектор Dolby Vision (P5/P7/P8, BL+RPU, FEL/MEL, videotype, ffprobe)
    var vtStr = String(item.videotype || item.VideoType || '').toLowerCase();
    var ffStr = '';
    try { if (item.ffprobe) ffStr = JSON.stringify(item.ffprobe).toLowerCase(); } catch (eFf) {}
    var dvSource = combined + ' ' + vtStr + ' ' + ffStr;
    var isDV = /\b(dolby\s*vision|dolbyvision|dovi|hdrdv|dv|p[578]|profile\s*[578]|bl\s*\+\s*(el\s*\+\s*)?rpu|fel|mel|rpu)\b/i.test(dvSource) || /dvhe|dvh1|dolby\s*vision/i.test(ffStr);
    var isHDR = /\b(hdr10\+?|hdr|hlg)\b/i.test(combined + ' ' + vtStr);
    // Слой 2: Подозрительные на скрытый DV релизы (2160p Hybrid или 2160p HDR MP4)
    var isSuspectDV = !isDV && res >= 2160 && (/\bhybrid\b/i.test(tl) || (isHDR && /\bmp4\b/i.test(tl)));

    // Русская аудиодорожка
    var isRuTracker = /(rutracker|rutor|kinozal|nnmclub|nnm-club|megapeer|selezen|bitru|toloka|lostfilm|baibako|newstudio)/i.test(tracker);
    var hasRusVoiceMarker = /(дубляж|дублирован|\bдб\b|\bdub\b|\bmvo\b|\bdvo\b|\bavo\b|\bпм\b|\bпд\b|\brus\b|русск|lostfilm|hdrezka|red\s*head|rhs|пифагор|кубик|kubik|newstudio|baibako|alexfilm|jaskier|tvshows|coldfilm|anilibria|animedia|студийн|официальн|лиценз|звук\s*с\s*ts|многоголос|двухголос|одноголос)/i.test(combined);
    var isSubOnly = /(субтитр|\bsub\b|subs\s*only|только\s*суб|оригинал\s*\+\s*суб)/i.test(combined) && !hasRusVoiceMarker;
    var isEngOnly = /\b(original|eng\s*only|english\s*only|no\s*rus)\b/i.test(combined) && !hasRusVoiceMarker;
    var hasRusAudio = hasRusVoiceMarker || (isRuTracker && !isSubOnly && !isEngOnly);
    var isDub = /(дубляж|дублирован|\bдб\b|\bdub\b|лиценз|официальн|пифагор|red\s*head|rhs|мосфильм)/i.test(combined);

    // Тип релиза
    var releaseScore = 0;
    if (/\b(remux|bdremux)\b/i.test(tl)) releaseScore = 14;
    else if (/\b(web-?dl|bluray|blu-?ray|bdrip)\b/i.test(tl)) releaseScore = 12;
    else if (/\b(webrip|hdtv)\b/i.test(tl)) releaseScore = 7;
    else if (/\b(hdrip)\b/i.test(tl)) releaseScore = 4;

    // Сезоны и серии (для сериалов)
    var seasons = [];
    if (Array.isArray(item && item.seasons)) {
      for (var s = 0; s < item.seasons.length; s++) {
        var sn = Number(item.seasons[s]);
        if (sn > 0 && seasons.indexOf(sn) === -1) seasons.push(sn);
      }
    }
    var mRange = tl.match(/(?:s0*(\d{1,2})\s*[-–]\s*s?0*(\d{1,2})|сезон[ыа]?\s*0*(\d{1,2})\s*[-–]\s*0*(\d{1,2})|0*(\d{1,2})\s*[-–]\s*0*(\d{1,2})\s*сезон)/i);
    if (mRange) {
      var r1 = Number(mRange[1] || mRange[3] || mRange[5]) || 0;
      var r2 = Number(mRange[2] || mRange[4] || mRange[6]) || 0;
      if (r1 > 0 && r2 >= r1 && r2 - r1 <= 30) {
        for (var k = r1; k <= r2; k++) {
          if (seasons.indexOf(k) === -1) seasons.push(k);
        }
      }
    }
    if (!seasons.length) {
      var mSingle = tl.match(/(?:\bs0*(\d{1,2})(?:e\d|\b)|сезон\s*[:№#]?\s*0*(\d{1,2})\b|\b0*(\d{1,2})\s*сезон)/i);
      if (mSingle) {
        var sOne = Number(mSingle[1] || mSingle[2] || mSingle[3]) || 0;
        if (sOne > 0) seasons.push(sOne);
      }
    }

    var epInfo = (typeof parseTorrentEpisodeInfo === 'function') ? parseTorrentEpisodeInfo(title) : { epFrom: 0, epTo: 0, epCount: 0, epTotal: 0, isComplete: false, isPartialTail: false, isSingleEp: false, singleEpNum: 0, hasEpInfo: false };
    var epFrom = epInfo.epFrom;
    var epTo = epInfo.epTo;
    var epCount = epInfo.epCount;
    var epGot = epInfo.epTo;
    var epTotal = epInfo.epTotal;
    var isComplete = epInfo.isComplete;
    var isPartialTail = epInfo.isPartialTail;
    var isSingleEp = epInfo.isSingleEp;

    var seeders = Math.max(0, Number(item && (item.Seeders || item.seeders)) || 0);
    var sizeBytes = Math.max(0, Number(item && (item.Size || item.size)) || 0);

    // Оценочный битрейт в Мбит/с
    var estMbps = 0;
    if (sizeBytes > 0) {
      var durSec = 0;
      if (isTv) {
        var epRunMin = 45;
        if (card && Array.isArray(card.episode_run_time) && card.episode_run_time[0] > 5) {
          epRunMin = Number(card.episode_run_time[0]) || 45;
        }
        var estEps = epCount > 0 ? epCount : (epTotal > 0 ? epTotal : 8);
        if (seasons.length > 1 && epCount <= 0) estEps = seasons.length * 8;
        durSec = Math.max(1, estEps) * epRunMin * 60;
      } else {
        var runMin = (card && Number(card.runtime) > 20) ? Number(card.runtime) : 105;
        durSec = runMin * 60;
      }
      estMbps = (sizeBytes * 8) / (durSec * 1000000);
    }

    return {
      item: item,
      title: title,
      tracker: tracker,
      res: res,
      isCam: isCam,
      isDV: isDV,
      isSuspectDV: isSuspectDV,
      isHDR: isHDR,
      infoHash: extractTorrentInfoHash(item.Hash || item.MagnetUri || item.Link || ''),
      hasRusAudio: hasRusAudio,
      isDub: isDub,
      voiceStudio: (typeof extractTorrentVoiceStudio === 'function' ? extractTorrentVoiceStudio(item) : ''),
      releaseScore: releaseScore,
      seasons: seasons,
      epFrom: epFrom,
      epTo: epTo,
      epCount: epCount,
      epGot: epGot,
      epTotal: epTotal,
      isComplete: isComplete,
      isPartialTail: isPartialTail,
      isSingleEp: isSingleEp,
      seeders: seeders,
      sizeBytes: sizeBytes,
      estMbps: estMbps
    };
  }

  function scoreTorrentCandidate(meta, cfg, targetSeason, isTv, strict, minEpisode) {
    var preferredVoice = arguments.length > 6 ? (arguments[6] || '') : '';
    var isBadDvHashFn = arguments.length > 7 ? arguments[7] : null;
    if (!meta || !meta.item) return -Infinity;
    if (!meta.item.MagnetUri && !meta.item.Link && !meta.item.Hash) return -Infinity;

    // 1. Экранки
    if (cfg.excludeCam && meta.isCam) return -Infinity;

    // 2. Сезон и минимальная серия (для онгоинг-сериалов)
    if (isTv && targetSeason > 0 && meta.seasons.length > 0) {
      if (meta.seasons.indexOf(targetSeason) === -1) return -Infinity;
    }
    if (isTv && minEpisode > 0) {
      var hasEnoughEps = ((meta.epTo || meta.epGot) >= minEpisode) || (meta.isComplete && (meta.epTotal === 0 || meta.epTotal >= minEpisode));
      if (!hasEnoughEps) return -Infinity;
    }
    if (strict && isTv && cfg && cfg._hasCompleteOrStartPack && minEpisode <= 1) {
      if (meta.isPartialTail || (meta.isSingleEp && meta.epTotal > 1)) return -Infinity;
    }

    // 3. Строгие фильтры (в первом проходе)
    if (strict) {
      if (cfg.minSeeders > 0 && meta.seeders < cfg.minSeeders) return -Infinity;
      if (cfg.resolution !== 'any') {
        var wantRes = Number(cfg.resolution) || 1080;
        if (meta.res !== wantRes) return -Infinity;
      }
      if (cfg.rusAudio === 'required' && !meta.hasRusAudio) return -Infinity;
      if (cfg.dvMode === 'exclude' && meta.isDV) return -Infinity;
      if (cfg.hdrMode === 'exclude' && meta.isHDR) return -Infinity;
      if (cfg.maxBitrate > 0 && meta.estMbps > cfg.maxBitrate * 1.18) return -Infinity;
    } else {
      // Мягкий проход: стараемся всё равно не брать DV, если пользователь явно его исключил
      if (cfg.dvMode === 'exclude' && meta.isDV) return -Infinity;
      if (meta.seeders <= 0) return -1000;
    }

    if (meta.infoHash && typeof isBadDvHashFn === 'function' && isBadDvHashFn(meta.infoHash)) return -Infinity;

    // Режим «Максимум раздающих (сидов)»: приоритет строго по числу сидов (+ мягкий бонус любимой студии при >= 10 сидах)
    if (cfg.sortBy === 'seeders' || cfg.preset === 'max_seeders') {
      var seedScore = (meta.seeders * 1000) + (meta.hasRusAudio ? 200 : 0) + (meta.isComplete ? 100 : 0) + (meta.res >= 1080 ? 20 : 0);
      if (isTv && (meta.isPartialTail || (meta.isSingleEp && meta.epTotal > 1))) seedScore -= 500000;
      if (isTv && targetSeason > 0 && meta.seasons.length === 1 && meta.seasons[0] === targetSeason) seedScore += 50;
      if (preferredVoice && meta.seeders >= 10 && meta.voiceStudio && meta.voiceStudio.toLowerCase() === String(preferredVoice).toLowerCase()) {
        seedScore += 2500;
      }
      return seedScore;
    }

    var score = 0;

    // Разрешение
    if (cfg.resolution !== 'any') {
      var targetR = Number(cfg.resolution) || 1080;
      if (meta.res === targetR) score += 120;
      else if (meta.res > 0) score += Math.max(0, 70 - Math.abs(meta.res - targetR) / 25);
    } else {
      if (meta.res === 2160) score += 90;
      else if (meta.res === 1080) score += 80;
      else if (meta.res === 720) score += 55;
    }

    var effPriority = (cfg && cfg._effectivePriority) || (cfg && cfg.priorityMode) || 'seeders';
    var qMult = effPriority === 'quality' ? 1.4 : 1.0;

    // Битрейт / качество потока
    if (cfg.maxBitrate > 0 && meta.estMbps > 0) {
      if (meta.estMbps <= cfg.maxBitrate) {
        // Ближе к потолку битрейта = выше качество в рамках лимита
        score += 48 * qMult * (meta.estMbps / cfg.maxBitrate);
      } else if (meta.estMbps <= cfg.maxBitrate * 1.18) {
        // В пределах допуска 18% — сохраняем высокий балл, без обвала
        score += (42 - (meta.estMbps - cfg.maxBitrate) * 2) * qMult;
      } else {
        score -= Math.min(70, (meta.estMbps - cfg.maxBitrate * 1.18) * 5);
      }
    } else if (meta.estMbps > 0) {
      // Максимальный битрейт (логарифмически, чтобы битый гигантский файл не ломал всё)
      score += Math.min(62 * qMult, Math.log(1 + meta.estMbps) * 18 * qMult);
    } else if (meta.sizeBytes > 0) {
      // Если estMbps не удалось оценить, учитываем размер файла напрямую
      var szGb = meta.sizeBytes / (1024 * 1024 * 1024);
      score += Math.min(40 * qMult, Math.log(1 + szGb) * 12 * qMult);
    }

    // Сиды: в режиме «Приоритет раздачи» (онлайн) усилены, в «Приоритете качества» (и скачивании) сжаты
    if (effPriority === 'quality') {
      score += Math.min(25, Math.log(1 + meta.seeders) * 8);
      if (meta.seeders > 0 && meta.seeders < 3) score -= 8;
    } else {
      score += Math.min(95, Math.log(1 + meta.seeders) * 24);
      if (meta.seeders > 0 && meta.seeders < 5) score -= 35;
      else if (meta.seeders >= 5 && meta.seeders < 10) score -= 18;
    }

    // Русская озвучка + бонус за любимую студию этого сериала/фильма
    if (cfg.rusAudio !== 'any') {
      if (meta.hasRusAudio) score += 45;
      else score -= 60;
      if (meta.isDub) score += 15;
    }
    if (preferredVoice && meta.voiceStudio && meta.voiceStudio.toLowerCase() === String(preferredVoice).toLowerCase()) {
      score += 65;
    }

    // DV и HDR
    if (meta.infoHash && typeof isBadDvHashFn === 'function' && isBadDvHashFn(meta.infoHash)) return -Infinity;
    if (cfg.dvMode === 'prefer' && meta.isDV) score += 35;
    if (cfg.dvMode === 'exclude' && meta.isDV) score -= 90;
    if (cfg.dvMode === 'exclude' && meta.isSuspectDV) score -= 65;
    if (cfg.hdrMode === 'prefer' && meta.isHDR) score += 20;
    if (cfg.hdrMode === 'exclude' && meta.isHDR) score -= 35;

    // Тип релиза
    score += Math.round(meta.releaseScore * qMult);

    // При скачивании в торрент-клиент отдаём приоритет раздачам с прямой magnet-ссылкой или hash
    if (cfg && cfg._isDownload && meta.item) {
      var dlM = String(meta.item.MagnetUri || meta.item.magnet || '').trim();
      var dlH = meta.infoHash || extractTorrentInfoHash(meta.item.Hash || meta.item.hash || dlM || meta.item.Link || '');
      if (dlM.indexOf('magnet:') === 0 || dlH) score += 120;
      else score -= 40;
    }

    // Для сериалов: полнота серий и точное совпадение одного сезона
    if (isTv) {
      if (targetSeason > 0 && meta.seasons.length === 1 && meta.seasons[0] === targetSeason) {
        score += 35;
      } else if (targetSeason > 0 && meta.seasons.indexOf(targetSeason) !== -1) {
        score += 18;
      }
      if (meta.isComplete) score += 60;
      if (meta.isPartialTail) score -= 110; // обрезанное начало сезона (напр. 7-8 из 8) резко хуже полного сезона
      else if (meta.isSingleEp && (meta.epTotal > 1 || meta.epCount === 1)) score -= 120; // одиночная серия хуже пака
      else if (meta.epCount > 1) {
        if (meta.epTotal > 0) score += Math.min(30, Math.round((meta.epCount / meta.epTotal) * 30));
        else score += Math.min(30, meta.epCount * 2.5);
      }
    }

    return score;
  }


  // --- Schema rules & card menus (single source of truth for Switch & Sync Server) ---
  var SCHEMA_PLACEHOLDERS = {
    TODAY: 'YYYY-MM-DD (current local date)',
    TODAY_PLUS_1: 'YYYY-MM-DD (tomorrow, +1 day)',
    TODAY_PLUS_90: 'YYYY-MM-DD (+90 days)',
    RECENT_3Y: '(current_year - 3) + "-01-01"',
    YEAR_AGO: 'YYYY-MM-DD (today - 365 days, used in best12m)'
  };

  var SCHEMA_RULES_WRAP = {
  best12m_rules: {
    window_days: 365,
    movie_date_field: 'primary_release_date',
    tv_date_field: 'air_date',
    sort_by: 'vote_average.desc',
    title_suffix: ' (12 мес.)',
    drop_keys: [
      'primary_release_date.gte', 'primary_release_date.lte',
      'release_date.gte', 'release_date.lte',
      'first_air_date.gte', 'first_air_date.lte',
      'air_date.gte', 'air_date.lte',
      'sort_by', 'vote_count.gte', 'vote_average.gte'
    ],
    skip_prefixes: ['soviet_', 'w_classic_'],
    dedupe_strip_tokens: ['_new_', '_best_', '_best$'],
    thresholds: {
      world: {
        vote_average_gte: 6.8,
        movie_votes_gte: 120,
        tv_votes_gte: 50,
        cartoon_or_show_movie_votes_gte: 40,
        cartoon_or_show_tv_votes_gte: 20
      },
      local: {
        movie_vote_average_gte: 6.3,
        tv_vote_average_gte: 6.4,
        movie_votes_gte: 15,
        tv_votes_gte: 12,
        cartoon_or_show_votes_gte: 5
      }
    }
  },
  filter_rules: {
    pagination: {
      max_pages_default: 8,
      max_pages_subfilter: 10,
      min_visible_target: 10,
      grid_min_items: 18,
      grid_max_attempts_default: 10,
      grid_max_attempts_subfilter: 12
    },
    hide_watched_default: true,
    hide_watching_default: true,
    hide_favorites_default: true,
    own_origin_countries: ['RU', 'SU', 'BY'],
    ru_localization: {
      require_cyrillic_title: true,
      allow_numeric_title_with_ru_overview: true,
      min_overview_default: 5,
      min_overview_require_ru_loc: 3
    },
    kids_0_6: {
      max_age: 6,
      blocked_genres: [99, 27, 53, 80, 10752, 10768, 10763, 10764, 10767, 28, 878, 10759, 10765],
      safe_genres: [16, 10751, 10762]
    },
    kids_7_12: {
      max_age: 12,
      blocked_genres: [99, 27, 53, 80, 10752, 10768, 10763, 10764, 10767],
      safe_genres: [16, 10751, 12, 35, 14, 878, 10762, 10765]
    }
  },
  card_menus: {
    version: 1,
    timer_rules: {
      disable_all_timers_default: true,
      auto_torrent_timer_default: true,
      countdown_sec: 5,
      cancel_on_dpad: true
    },
    short_tap_rules: {
      watching: 'instant_or_menu',
      favorites: 'open_menu',
      friends_recs: 'open_card',
      catalog: 'open_card',
      watched: 'open_card',
      hidden: 'open_card'
    },
    menus: {
      watching: {
        auto_action: 'torrent',
        auto_fallback_action: 'card',
        items: [
          { action: 'torrent', title: 'Открыть торрент', title_tv: 'Продолжить серию', subtitle: 'Перейти к сохранённой раздаче', when: ['has_torrent'], selected: true },
          { action: 'torrent_list', title: 'Список серий торрента', subtitle: 'Открыть список файлов без автозапуска серии', when: ['has_torrent', 'is_tv'] },
          { action: 'card', title: 'Открыть карточку фильма', subtitle: 'Описание, сезоны и раздачи', when: ['!has_torrent'], selected: true },
          { action: 'download_torrent', title: '⬇ Скачать торрент', subtitle: 'Подобрать лучший торрент и скачать', subtitle_has_torrent: 'Скачать сохранённую раздачу в торрент-клиент', exclude_platforms: ['switch'] },
          { action: 'watched', title: 'Отметить «Просмотрено»', subtitle: 'Убрать из «Смотрю сейчас» и скрыть с главной' },
          { action: 'remove', title: 'Убрать из «Смотрю сейчас»', subtitle: 'Просто убрать с полки' },
          { action: 'replace_bad_dv', title: '⚠ Неверные цвета (DV) — заменить раздачу', subtitle: 'Добавить текущую раздачу в чёрный список и найти другую', when: ['has_torrent'] },
          { action: 'card', title: 'Открыть карточку фильма', subtitle: 'Описание, сезоны и другие раздачи', when: ['has_torrent'] }
        ]
      },
      favorites: {
        auto_action: 'best_torrent',
        items: [
          { action: 'best_torrent', title: '▶ Лучший торрент (Play)', subtitle: 'Автоподбор лучшей раздачи по настройкам устройства', selected: true },
          { action: 'download_torrent', title: '⬇ Скачать торрент', subtitle: 'Подобрать лучший торрент и открыть в торрент-клиенте', exclude_platforms: ['switch'] },
          { action: 'search_torrents', title: 'Искать торренты', subtitle: 'Открыть весь список раздач вручную' },
          { action: 'card', title: 'Открыть карточку фильма', subtitle: 'Описание, сезоны и раздачи' },
          { action: 'toggle_watching', title: 'Добавить в «Смотрю сейчас»', title_active: 'Убрать из «Смотрю сейчас»', subtitle: 'Перенести на верхнюю полку', subtitle_active: 'Убрать с верхней полки', state_key: 'is_watching' },
          { action: 'watched', title: 'Отметить «Просмотрено»', subtitle: 'Переместить в просмотренное и скрыть с главной' },
          { action: 'remove_favorite', title: 'Убрать из «Избранного»', subtitle: 'Удалить из списка избранного Торшера' }
        ]
      },
      grid: {
        auto_action: 'search_torrents',
        items: [
          { action: 'open_card', title: '🎬 Открыть карточку фильма', when: ['is_personal_top_or_watching'] },
          { action: 'search_torrents', title: 'Искать торренты', selected: true },
          { action: 'download_torrent', title: '⬇ Скачать торрент', exclude_platforms: ['switch'] },
          { action: 'toggle_favorite', title: 'Добавить в «Избранное»', title_active: 'Убрать из «Избранного»', state_key: 'is_favorite', when: ['has_id'] },
          { action: 'toggle_watched', title: 'Отметить «Просмотрено»', title_active: 'Убрать из «Просмотрено»', state_key: 'is_watched', when: ['has_id'] },
          { action: 'toggle_watching', title: 'Добавить в «Смотрю сейчас»', title_active: 'Убрать из «Смотрю сейчас»', state_key: 'is_watching', when: ['has_id'] },
          { action: 'toggle_hidden', title: '✕ Скрыть (неинтересно)', title_active: 'Убрать из «Скрытых»', state_key: 'is_hidden', when: ['has_id'] }
        ]
      },
      friend_rec: {
        items: [
          { action: 'watching', title: '▶ Смотреть сейчас', subtitle: 'Перенести в «Смотрю сейчас» и открыть карточку', selected: true },
          { action: 'favorite', title: '★ Добавить в Избранное', subtitle: 'Перенести из рекомендаций в Избранное' },
          { action: 'save', title: '📌 Оставить на полке «Друзья рекомендуют»', subtitle: 'Сохранить на полке на потом' }
        ]
      },
      quality_mismatch: {
        title_template: 'Качество торрента отличается ({saved_quality})',
        items: [
          { action: 'best', title_template: '🎯 Подобрать лучший под это устройство ({target_quality})', subtitle: 'Найти и запустить торрент по настройкам этого устройства', selected: true },
          { action: 'keep', title_template: '▶ Запустить сохранённый ({saved_quality})', subtitle: 'Открыть торрент без переподбора' }
        ]
      }
    }
  }
  };

  // --- TorsherCore API v1 methods ---

  function buildCatalogSchemaHeadless(opts) {
    opts = opts || {};
    var todayYmd = opts.today_ymd && parseYmdParts(opts.today_ymd) ? String(opts.today_ymd) : '';
    var templatize = !!opts.templatize;

    var tmplEngine = createCatalogEngine({
      formatToday: function () { return '{TODAY}'; },
      formatDateOffset: function (days) {
        if (days === 1) return '{TODAY_PLUS_1}';
        if (days === 90) return '{TODAY_PLUS_90}';
        return '{TODAY_PLUS_' + days + '}';
      },
      getRecent3Y: function () { return '{RECENT_3Y}'; }
    });

    var concreteToday = todayYmd || formatTodayCore();
    var concreteRecent3Y = computeRecent3YCore(concreteToday);
    var concretePlus1 = formatDateOffsetCore(1, concreteToday);
    var concretePlus90 = formatDateOffsetCore(90, concreteToday);

    function applyConcreteDates(ep) {
      return String(ep || '')
        .replace(/\{TODAY_PLUS_90\}/g, concretePlus90)
        .replace(/\{TODAY_PLUS_1\}/g, concretePlus1)
        .replace(/\{TODAY\}/g, concreteToday)
        .replace(/\{RECENT_3Y\}/g, concreteRecent3Y);
    }

    var scopeOrder = ['ru', 'world', 'tr', 'kr', 'in', 'anime', 'shows'];
    var scopesData = {
      ru: tmplEngine.getRuBlocksConfig(),
      world: tmplEngine.getWorldBlocksConfig(),
      tr: tmplEngine.getTrBlocksConfig(),
      kr: tmplEngine.getKrBlocksConfig(),
      in: tmplEngine.getInBlocksConfig(),
      anime: tmplEngine.getAnimeBlocksConfig(),
      shows: tmplEngine.getShowsBlocksConfig()
    };
    var rowsIndex = tmplEngine.getAllRowsIndex();
    var animeActionRows = tmplEngine.getAnimeActionRows();

    function detectMedia(ep) {
      return String(ep || '').indexOf('discover/tv') === 0 ? 'tv' : 'movie';
    }

    var rows = [];
    var rowSeen = {};
    for (var si = 0; si < scopeOrder.length; si++) {
      var scope = scopeOrder[si];
      var blocks = scopesData[scope] || [];
      for (var bi = 0; bi < blocks.length; bi++) {
        var block = blocks[bi];
        var idxSample = block.rows && block.rows[0] ? rowsIndex[block.rows[0].id] : null;
        var tag = idxSample ? idxSample.tag : '';
        for (var ri = 0; ri < block.rows.length; ri++) {
          var r = block.rows[ri];
          if (rowSeen[r.id]) continue;
          rowSeen[r.id] = true;
          var entry = rowsIndex[r.id];
          var rowObj = {
            id: r.id,
            title: r.title,
            labeled_title: entry ? entry.labeledTitle : r.title,
            scope: scope,
            block_id: block.id,
            block_title: block.title,
            block_group: block.group || 'main',
            tag: tag,
            media: detectMedia(r.endpoint),
            endpoint_template: r.endpoint,
            is_best: !!r.isBest,
            exclude_own: !!r.excludeOwn,
            require_ru_loc: !!r.requireRuLoc,
            is_world_animation: !!r.isWorldAnimation,
            sub_filter: r.subFilter || ''
          };
          if (!templatize) {
            rowObj.endpoint = applyConcreteDates(r.endpoint);
          }
          rows.push(rowObj);
        }
      }
    }

    for (var ai = 0; ai < animeActionRows.length; ai++) {
      var ar = animeActionRows[ai];
      if (rowSeen[ar.id]) continue;
      rowSeen[ar.id] = true;
      var aObj = {
        id: ar.id,
        title: ar.title,
        labeled_title: ar.title,
        scope: 'anime',
        block_id: 'anime_action',
        block_title: 'Аниме: Экшен и фантастика',
        block_group: 'action',
        tag: '[Аниме]',
        media: detectMedia(ar.endpoint),
        endpoint_template: ar.endpoint,
        is_best: !!ar.isBest,
        exclude_own: !!ar.excludeOwn,
        require_ru_loc: !!ar.requireRuLoc,
        is_world_animation: !!ar.isWorldAnimation,
        sub_filter: ar.subFilter || ''
      };
      if (!templatize) {
        aObj.endpoint = applyConcreteDates(ar.endpoint);
      }
      rows.push(aObj);
    }

    function idsForScopeGroup(sc, grp) {
      var blks = scopesData[sc] || [];
      var out = [];
      for (var i = 0; i < blks.length; i++) {
        if (blks[i].group !== grp) continue;
        for (var j = 0; j < blks[i].rows.length; j++) out.push(blks[i].rows[j].id);
      }
      return out;
    }

    function mainIdsForScope(sc) {
      var blks = scopesData[sc] || [];
      var out = [];
      for (var i = 0; i < blks.length; i++) {
        if (blks[i].group && blks[i].group !== 'main') continue;
        for (var j = 0; j < blks[i].rows.length; j++) out.push(blks[i].rows[j].id);
      }
      return out;
    }

    var sections = {
      all_movies: {
        title: 'Фильмы (Наше + Мир)',
        row_ids: ['ru_new_movies', 'ru_best_movies', 'soviet_movies', 'soviet_kids', 'w_new_movies', 'w_best_movies', 'w_classic_movies'],
        world_first_supported: true
      },
      all_movies_genres: {
        title: 'Фильмы: Жанры (Наше + Мир)',
        row_ids: idsForScopeGroup('ru', 'movies').concat(idsForScopeGroup('world', 'movies')),
        world_first_supported: true
      },
      all_tv: {
        title: 'Сериалы (Наше + Мир)',
        row_ids: ['ru_new_series', 'ru_best_series', 'soviet_series', 'w_new_series', 'w_best_series', 'w_classic_series'],
        world_first_supported: true
      },
      all_tv_genres: {
        title: 'Сериалы: Жанры (Наше + Мир)',
        row_ids: idsForScopeGroup('ru', 'tv').concat(idsForScopeGroup('world', 'tv')),
        world_first_supported: true
      },
      all_cartoons: {
        title: 'Мультфильмы (Все)',
        row_ids: [
          'ru_new_cartoons_m', 'ru_best_cartoons_m',
          'ru_new_cartoons_tv', 'ru_best_cartoons_tv',
          'soviet_cartoons_movie', 'soviet_cartoons_tv',
          'w_new_cartoons_m', 'w_best_cartoons_m',
          'w_new_cartoons_tv', 'w_best_cartoons_tv',
          'w_classic_cartoons', 'w_classic_cartoons_tv'
        ],
        world_first_supported: true
      },
      all_cartoons_movie: {
        title: 'Полнометражные мультфильмы',
        row_ids: ['ru_new_cartoons_m', 'ru_best_cartoons_m', 'soviet_cartoons_movie', 'w_new_cartoons_m', 'w_best_cartoons_m', 'w_classic_cartoons'],
        world_first_supported: true
      },
      all_cartoons_tv: {
        title: 'Мультсериалы',
        row_ids: ['ru_new_cartoons_tv', 'ru_best_cartoons_tv', 'soviet_cartoons_tv', 'w_new_cartoons_tv', 'w_best_cartoons_tv', 'w_classic_cartoons_tv'],
        world_first_supported: true
      },
      ru: { title: 'Наше кино (Главная)', row_ids: mainIdsForScope('ru') },
      ru_movies: { title: 'Наше кино: Жанры фильмов', row_ids: idsForScopeGroup('ru', 'movies') },
      ru_tv: { title: 'Наше кино: Жанры сериалов', row_ids: idsForScopeGroup('ru', 'tv') },
      ru_cartoons: {
        title: 'Наши мультфильмы',
        row_ids: ['ru_new_cartoons_m', 'ru_best_cartoons_m', 'ru_new_cartoons_tv', 'ru_best_cartoons_tv', 'soviet_cartoons_movie', 'soviet_cartoons_tv']
      },
      ru_soviet: {
        title: 'Советское кино (СССР)',
        row_ids: ['soviet_movies', 'soviet_series', 'soviet_cartoons_movie', 'soviet_cartoons_tv', 'soviet_kids'],
        skip_best12m: true
      },
      ru_soviet_kids: {
        title: 'Советские мультфильмы и сказки',
        row_ids: ['soviet_cartoons_movie', 'soviet_cartoons_tv', 'soviet_kids'],
        skip_best12m: true
      },
      world: { title: 'Мировое кино (Главная)', row_ids: mainIdsForScope('world') },
      world_movies: { title: 'Мировое кино: Жанры фильмов', row_ids: idsForScopeGroup('world', 'movies') },
      world_tv: { title: 'Мировое кино: Жанры сериалов', row_ids: idsForScopeGroup('world', 'tv') },
      world_cartoons: {
        title: 'Мировые мультфильмы',
        row_ids: ['w_new_cartoons_m', 'w_best_cartoons_m', 'w_new_cartoons_tv', 'w_best_cartoons_tv', 'w_classic_cartoons', 'w_classic_cartoons_tv']
      },
      world_classic: {
        title: 'Мировая классика (1960–1999)',
        row_ids: ['w_classic_movies', 'w_classic_series', 'w_classic_cartoons', 'w_classic_cartoons_tv'],
        skip_best12m: true
      },
      tr: { title: 'Турецкое кино (Главная)', row_ids: mainIdsForScope('tr') },
      tr_tv: { title: 'Турецкие сериалы', row_ids: idsForScopeGroup('tr', 'tv') },
      tr_movies: { title: 'Турецкие фильмы', row_ids: idsForScopeGroup('tr', 'movies') },
      kr: { title: 'Корейское кино и дорамы', row_ids: mainIdsForScope('kr') },
      kr_tv: { title: 'Корейские дорамы (Жанры)', row_ids: idsForScopeGroup('kr', 'tv') },
      kr_movies: { title: 'Корейские фильмы (Жанры)', row_ids: idsForScopeGroup('kr', 'movies') },
      in: { title: 'Индийское кино (Главная)', row_ids: mainIdsForScope('in') },
      in_movies: { title: 'Индийские фильмы (Жанры)', row_ids: idsForScopeGroup('in', 'movies') },
      in_regions: { title: 'Индийское кино (Регионы)', row_ids: idsForScopeGroup('in', 'regions') },
      in_tv: { title: 'Индийские сериалы', row_ids: idsForScopeGroup('in', 'tv') },
      anime: { title: 'Аниме (Главная)', row_ids: mainIdsForScope('anime') },
      anime_tv: { title: 'Аниме-сериалы (Жанры)', row_ids: idsForScopeGroup('anime', 'tv') },
      anime_movies: { title: 'Аниме-фильмы (Жанры)', row_ids: idsForScopeGroup('anime', 'movies') },
      anime_action: {
        title: 'Аниме: Экшен и фантастика',
        row_ids: animeActionRows.map(function (r) { return r.id; })
      },
      east_asia: {
        title: 'Восток и Азия',
        row_ids: [
          'tr_new_series', 'tr_best_series', 'tr_best_movies',
          'kr_new_series', 'kr_best_series', 'kr_best_movies',
          'in_new_movies', 'in_best_movies',
          'anime_new_rom_series', 'anime_best_rom_series', 'anime_best_movies'
        ]
      },
      shows: { title: 'ТВ-шоу (РФ)', row_ids: mainIdsForScope('shows') },
      shows_genres: { title: 'ТВ-шоу (Категории)', row_ids: idsForScopeGroup('shows', 'genres') },
      kids_0_6: {
        title: 'Детский экран (0–6 лет)',
        row_ids: [
          'ru_best_cartoons_tv', 'ru_new_cartoons_tv',
          'soviet_cartoons_movie', 'soviet_cartoons_tv',
          'ru_best_cartoons_m', 'ru_new_cartoons_m',
          'w_best_cartoons_tv', 'w_new_cartoons_tv',
          'w_classic_cartoons', 'w_best_cartoons_m'
        ],
        skip_best12m: true
      },
      kids_7_12: {
        title: 'Детский экран (7–12 лет)',
        row_ids: [
          'ru_best_cartoons_m', 'ru_new_cartoons_m',
          'ru_m_family_best', 'soviet_kids',
          'ru_best_cartoons_tv',
          'w_best_cartoons_m', 'w_new_cartoons_m',
          'w_m_family_best', 'w_best_cartoons_tv',
          'anime_best_movies', 'w_classic_cartoons'
        ],
        skip_best12m: true
      }
    };

    var presets = COMBO_PRESETS.map(function (p) {
      var desc = p.subtitlePrefix ? (p.subtitlePrefix + ' (' + formatRowsCount(p.rows.length) + ')') : '';
      return {
        id: p.id,
        title: p.title,
        subtitle: desc,
        description: desc,
        row_ids: p.rows.slice()
      };
    });

    return {
      schema_version: 1,
      plugin_version: templatize ? PLUGIN_VER : PLUGIN_VER_STR,
      placeholders: SCHEMA_PLACEHOLDERS,
      best12m_rules: SCHEMA_RULES_WRAP.best12m_rules,
      filter_rules: SCHEMA_RULES_WRAP.filter_rules,
      card_menus: SCHEMA_RULES_WRAP.card_menus,
      presets: presets,
      sections: sections,
      rows: rows
    };
  }

  function extractAudioTagsHeadless(itemOrTitle) {
    var raw = '';
    if (typeof itemOrTitle === 'string') {
      raw = itemOrTitle;
    } else if (itemOrTitle && typeof itemOrTitle === 'object') {
      var vArr = Array.isArray(itemOrTitle.voices) ? itemOrTitle.voices.join(' ') : '';
      raw = String(itemOrTitle.Title || itemOrTitle.title || itemOrTitle.Name || '') + ' ' + vArr;
    }
    var s = raw.toLowerCase();
    var tags = [];
    function add(t) { if (tags.indexOf(t) === -1) tags.push(t); }
    if (/(дубляж|дублирован|\bдб\b|\bdub\b|лиценз|мосфильм)/i.test(s)) add('Дубляж');
    if (/lostfilm|лостфильм/i.test(s)) add('LostFilm');
    if (/hdrezka|резка/i.test(s)) add('HDRezka');
    if (/кубик\s*в\s*кубе|kubik\s*v\s*kube|\bквк\b/i.test(s)) add('Кубик в Кубе');
    if (/red\s*head\s*sound|\brhs\b/i.test(s)) add('RHS');
    if (/пифагор|pifagor/i.test(s)) add('Пифагор');
    if (/newstudio|ньюстудио/i.test(s)) add('NewStudio');
    if (/baibako|байбако/i.test(s)) add('BaibaKo');
    if (/alexfilm|алексфильм/i.test(s)) add('AlexFilm');
    if (/jaskier|яскъер|яскьер/i.test(s)) add('Jaskier');
    if (/tvshows|твшоус/i.test(s)) add('TVShows');
    if (/coldfilm|колдфильм/i.test(s)) add('ColdFilm');
    if (/anilibria|анилибрия/i.test(s)) add('AniLibria');
    if (/goblin|гоблин/i.test(s)) add('Goblin');
    if (!tags.length && /\bmvo\b|многоголос/i.test(s)) add('MVO');
    if (!tags.length && /\bdvo\b|двухголос/i.test(s)) add('DVO');
    if (!tags.length && /\bavo\b|одноголос/i.test(s)) add('AVO');
    if (!tags.length && /\brus\b|русск/i.test(s)) add('RUS');
    return tags;
  }

  function parseSeasonNumberFromTitle(title) {
    var tl = String(title || '').toLowerCase();
    var mRange = tl.match(/(?:s0*(\d{1,2})\s*[-–]\s*s?0*(\d{1,2})|сезон[ыа]?\s*0*(\d{1,2})\s*[-–]\s*0*(\d{1,2})|0*(\d{1,2})\s*[-–]\s*0*(\d{1,2})\s*сезон)/i);
    if (mRange) {
      return { season: Number(mRange[1] || mRange[3] || mRange[5]) || 0, isMultiSeason: true };
    }
    var mSingle = tl.match(/(?:\bs0*(\d{1,2})(?:e\d|\b)|сезон\s*[:№#]?\s*0*(\d{1,2})\b|\b0*(\d{1,2})\s*сезон)/i);
    if (mSingle) {
      return { season: Number(mSingle[1] || mSingle[2] || mSingle[3]) || 0, isMultiSeason: false };
    }
    return { season: 0, isMultiSeason: false };
  }

  function parseEpisodeInfoHeadless(title) {
    var ep = parseTorrentEpisodeInfo(title);
    var sInfo = parseSeasonNumberFromTitle(title);
    var isPack = !!(sInfo.isMultiSeason || ep.isComplete || ep.epCount > 1 || (!ep.hasEpInfo && sInfo.season > 0));
    var isFullSeason = !!(ep.isComplete || (!ep.hasEpInfo && sInfo.season > 0 && !ep.isSingleEp));
    return {
      season: sInfo.season,
      ep_from: ep.epFrom,
      ep_to: ep.epTo,
      is_pack: isPack,
      is_full_season: isFullSeason,
      audio_tags: extractAudioTagsHeadless(title)
    };
  }

  function resolveHeadlessPresetConfig(opts) {
    opts = opts || {};
    var presetId = String(opts.preset || 'optimal_1080').toLowerCase();
    var cfg = null;

    if (opts.travel_mode) {
      var tpKey = String(opts.travel_preset || 'lite_sd').toLowerCase();
      var tp = TRAVEL_MODE_PRESETS[tpKey] || TRAVEL_MODE_PRESETS.lite_sd;
      cfg = Object.assign({ resolution: '480', maxBitrate: 2.5, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'exclude', excludeCam: true, minSeeders: 3, sortBy: 'seeders', priorityMode: 'seeders', preset: tp.id }, tp.cfg);
    } else if (presetId === '4k_sdr') {
      cfg = { preset: '4k_sdr', resolution: '2160', maxBitrate: 0, rusAudio: 'required', dvMode: 'exclude', hdrMode: 'exclude', excludeCam: true, minSeeders: 5, sortBy: '' };
    } else {
      var aliasMap = {
        '4k_hdr': 'cinema_4k_hdr',
        'cinema_4k_hdr': 'cinema_4k_hdr',
        '4k_dv': 'cinema_4k_dv',
        'cinema_4k_dv': 'cinema_4k_dv',
        'optimal_1080': 'optimal_1080',
        '1080p': 'optimal_1080',
        'mobile_econ': 'mobile_eco',
        'mobile_eco': 'mobile_eco',
        '720p': 'fast_720',
        'fast_720': 'fast_720',
        'sd_480': 'lite_sd',
        '480p': 'lite_sd',
        'lite_sd': 'lite_sd',
        'max_seeders': 'max_seeders'
      };
      var mapped = aliasMap[presetId] || 'optimal_1080';
      var found = getBestPresetById(mapped) || BEST_TORRENT_PRESETS[0];
      cfg = Object.assign({ preset: found.id, sortBy: '' }, found.cfg);
    }

    cfg.priorityMode = (opts.priority_mode === 'quality') ? 'quality' : (cfg.priorityMode || 'seeders');
    cfg._effectivePriority = cfg.priorityMode;
    return cfg;
  }

  function qualityTagFromRes(res) {
    if (res >= 2160) return '4K';
    if (res >= 1080) return '1080p';
    if (res >= 720) return '720p';
    if (res >= 480) return '480p';
    return '';
  }

  function scoreTorrentsHeadless(torrents, opts) {
    if (!Array.isArray(torrents) || !torrents.length) return [];
    opts = opts || {};
    var isTv = !!opts.is_tv;
    var targetSeason = Math.max(0, Number(opts.target_season) || 0);
    var minEpisode = Math.max(0, Number(opts.min_episode) || 0);
    var preferredVoice = String(opts.preferred_voice || '').trim();
    var cfg = resolveHeadlessPresetConfig(opts);

    var dvBlackMap = {};
    if (Array.isArray(opts.dv_blacklist)) {
      for (var bi = 0; bi < opts.dv_blacklist.length; bi++) {
        var bh = String(opts.dv_blacklist[bi] || '').trim().toLowerCase();
        if (bh) dvBlackMap[bh] = true;
      }
    }
    var isBadDvFn = function (h) {
      return !!(h && dvBlackMap[String(h).toLowerCase()]);
    };

    var cardStub = {
      title: opts.target_title || '',
      original_title: opts.original_title || '',
      runtime: Number(opts.runtime) || 0,
      episode_run_time: opts.episode_run_time ? [Number(opts.episode_run_time)] : null
    };

    var metas = [];
    var hasCompleteOrStartPack = false;
    for (var i = 0; i < torrents.length; i++) {
      var t = torrents[i] || {};
      var origIdx = (t.idx !== undefined && t.idx !== null) ? t.idx : i;
      var rawHash = String(t.hash || t.Hash || '').trim().toLowerCase();
      var normItem = {
        Title: String(t.title || t.Title || ''),
        Size: Math.max(0, Number(t.size_bytes !== undefined ? t.size_bytes : (t.Size || t.size)) || 0),
        Seeders: Math.max(0, Number(t.seeders !== undefined ? t.seeders : t.Seeders) || 0),
        Tracker: String(t.tracker || t.Tracker || ''),
        Hash: rawHash || ('headless_idx_' + origIdx),
        MagnetUri: String(t.magnet || t.MagnetUri || ''),
        Link: String(t.link || t.Link || ''),
        voices: t.voices,
        videotype: t.videotype,
        quality: t.quality,
        seasons: t.seasons,
        ffprobe: t.ffprobe
      };
      var meta = parseTorrentMeta(normItem, cardStub, isTv, opts.stop_words || null);
      if (rawHash) meta.infoHash = rawHash;
      meta._origIdx = origIdx;
      meta._raw = t;
      if (isTv && !meta.isCam && (meta.isComplete || (meta.epFrom === 1 && meta.epCount > 1))) {
        hasCompleteOrStartPack = true;
      }
      metas.push(meta);
    }
    cfg._hasCompleteOrStartPack = hasCompleteOrStartPack;

    var scored = [];
    for (var j = 0; j < metas.length; j++) {
      var m = metas[j];
      var isBlacklisted = !!(m.infoHash && isBadDvFn(m.infoHash));
      var scStrict = isBlacklisted ? -Infinity : scoreTorrentCandidate(m, cfg, targetSeason, isTv, true, minEpisode, preferredVoice, isBadDvFn);
      var scSoft = isBlacklisted ? -Infinity : scoreTorrentCandidate(m, cfg, targetSeason, isTv, false, minEpisode, preferredVoice, isBadDvFn);
      var passedStrict = isFinite(scStrict);
      var finalScore;
      if (passedStrict) {
        finalScore = Math.round(scStrict + 10000);
      } else if (isFinite(scSoft)) {
        finalScore = Math.round(scSoft);
      } else {
        finalScore = isBlacklisted ? -99999 : -50000;
      }

      var qTag = qualityTagFromRes(m.res);
      var aTags = extractAudioTagsHeadless(m.item);
      var epOut = parseEpisodeInfoHeadless(m.title);
      var reasonParts = [];
      if (isBlacklisted) reasonParts.push('DV-чёрный список');
      else {
        if (qTag) reasonParts.push(qTag);
        if (m.isDV) reasonParts.push('DV');
        else if (m.isHDR) reasonParts.push('HDR');
        if (aTags.length) reasonParts.push(aTags[0]);
        else if (m.hasRusAudio) reasonParts.push('RUS');
        if (m.seeders > 0) reasonParts.push(m.seeders + ' сид');
      }

      scored.push({
        idx: m._origIdx,
        score: finalScore,
        score_reason: reasonParts.join(' + '),
        quality_tag: qTag,
        audio_tags: aTags,
        is_dv: !!m.isDV,
        is_hdr: !!m.isHDR,
        ep_info: {
          season: epOut.season,
          ep_from: epOut.ep_from,
          ep_to: epOut.ep_to,
          is_pack: epOut.is_pack,
          is_full_season: epOut.is_full_season
        },
        _sizeBytes: m.sizeBytes,
        _seeders: m.seeders,
        _isCam: m.isCam,
        _hasRus: m.hasRusAudio,
        _res: m.res,
        _title: m.title
      });
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (b._seeders || 0) - (a._seeders || 0);
    });

    return scored.map(function (x) {
      return {
        idx: x.idx,
        score: x.score,
        score_reason: x.score_reason,
        quality_tag: x.quality_tag,
        audio_tags: x.audio_tags,
        is_dv: x.is_dv,
        is_hdr: x.is_hdr,
        ep_info: x.ep_info
      };
    });
  }

  function buildQuickPicksHeadless(sortedTorrents, opts) {
    if (!Array.isArray(sortedTorrents) || !sortedTorrents.length) return [];
    opts = opts || {};
    var picks = [];
    var usedIdx = {};

    function fmtSub(t) {
      var parts = [];
      var sz = formatSizeGb(t.size_bytes || t.Size || 0);
      if (sz) parts.push(sz);
      var sd = Number(t.seeders !== undefined ? t.seeders : t.Seeders) || 0;
      if (sd > 0) parts.push(sd + ' сид');
      return parts.join(' · ');
    }

    function firstVoice(t) {
      if (Array.isArray(t.audio_tags) && t.audio_tags.length) return t.audio_tags[0];
      var v = extractTorrentVoiceStudio(t.title || t.Title || '');
      return v || '';
    }

    function pushPick(t, badge, label) {
      if (!t || usedIdx[t.idx]) return false;
      usedIdx[t.idx] = true;
      picks.push({
        torrent_idx: t.idx,
        badge: badge || t.quality_tag || 'AUTO',
        label: label,
        sublabel: fmtSub(t)
      });
      return true;
    }

    // 1. Best overall
    var best = sortedTorrents[0];
    var bestVoice = firstVoice(best);
    pushPick(best, best.quality_tag || 'AUTO', 'Оптимальный' + (bestVoice ? (' · ' + bestVoice) : ''));

    // 2. Max seeders (if strictly higher seeders than best)
    var bestSeeds = Number(best.seeders || 0);
    var maxSeedCand = null;
    for (var i = 1; i < sortedTorrents.length; i++) {
      var c = sortedTorrents[i];
      if (usedIdx[c.idx]) continue;
      if (Number(c.seeders || 0) > bestSeeds && (!maxSeedCand || Number(c.seeders || 0) > Number(maxSeedCand.seeders || 0))) {
        maxSeedCand = c;
      }
    }
    if (maxSeedCand) {
      var mv = firstVoice(maxSeedCand);
      pushPick(maxSeedCand, maxSeedCand.quality_tag || 'СИДЫ', 'Макс. сидов' + (mv ? (' · ' + mv) : ''));
    }

    // 3. 4K SDR or 4K HDR/DV if not already picked
    var cand4kSdr = null;
    var cand4kHdr = null;
    var cand1080 = null;
    var cand720 = null;
    var candAltVoice = null;
    for (var k = 1; k < sortedTorrents.length; k++) {
      var item = sortedTorrents[k];
      if (usedIdx[item.idx]) continue;
      var q = String(item.quality_tag || '');
      if (q === '4K' && !item.is_hdr && !item.is_dv && !cand4kSdr) cand4kSdr = item;
      if (q === '4K' && (item.is_hdr || item.is_dv) && !cand4kHdr) cand4kHdr = item;
      if (q === '1080p' && !cand1080) cand1080 = item;
      if (q === '720p' && !cand720) cand720 = item;
      var iv = firstVoice(item);
      if (iv && bestVoice && iv.toLowerCase() !== bestVoice.toLowerCase() && !candAltVoice) candAltVoice = item;
    }

    if (picks.length < 4 && cand4kSdr) {
      var v4s = firstVoice(cand4kSdr);
      pushPick(cand4kSdr, '4K SDR', '4K SDR' + (v4s ? (' · ' + v4s) : ''));
    }
    if (picks.length < 4 && cand4kHdr) {
      var v4h = firstVoice(cand4kHdr);
      pushPick(cand4kHdr, cand4kHdr.is_dv ? '4K DV' : '4K HDR', (cand4kHdr.is_dv ? '4K Dolby Vision' : '4K HDR') + (v4h ? (' · ' + v4h) : ''));
    }
    if (picks.length < 4 && cand1080) {
      var v10 = firstVoice(cand1080);
      pushPick(cand1080, '1080p', 'Full HD' + (v10 ? (' · ' + v10) : ''));
    }
    if (picks.length < 4 && candAltVoice) {
      var va = firstVoice(candAltVoice);
      pushPick(candAltVoice, candAltVoice.quality_tag || 'ОЗВУЧКА', 'Озвучка · ' + va);
    }
    if (picks.length < 4 && cand720) {
      var v7 = firstVoice(cand720);
      pushPick(cand720, '720p', 'Эконом 720p' + (v7 ? (' · ' + v7) : ''));
    }

    return picks.slice(0, 4);
  }

  function parseAgeRatingHeadless(tmdbDetail, isTv) {
    if (!tmdbDetail || typeof tmdbDetail !== 'object') return '';
    var minAge = -1;
    if (isTv && tmdbDetail.content_ratings && Array.isArray(tmdbDetail.content_ratings.results)) {
      minAge = extractMinAgeFromTmdbRatings(tmdbDetail.content_ratings, true);
    } else if (!isTv && tmdbDetail.release_dates && Array.isArray(tmdbDetail.release_dates.results)) {
      minAge = extractMinAgeFromTmdbRatings(tmdbDetail.release_dates, false);
    } else if (Array.isArray(tmdbDetail.results)) {
      minAge = extractMinAgeFromTmdbRatings(tmdbDetail, !!isTv);
    } else {
      minAge = parseCertificationToMinAge(tmdbDetail.age_rating || tmdbDetail.pg || tmdbDetail.certification || tmdbDetail.rating);
    }
    if (minAge < 0) return '';
    if (minAge === 0) return '0+';
    if (minAge <= 6) return '6+';
    if (minAge <= 12) return '12+';
    if (minAge <= 16) return '16+';
    return '18+';
  }

  function filterTmdbItemsHeadless(items, rowDef, opts) {
    if (!Array.isArray(items) || !items.length) return [];
    rowDef = rowDef || {};
    opts = opts || {};

    var excludeOwn = !!rowDef.exclude_own;
    var requireRuLoc = !!rowDef.require_ru_loc;
    var isWorldAnimation = !!rowDef.is_world_animation;
    var subFilter = String(rowDef.sub_filter || '');
    var excludeAnime = opts.exclude_anime !== false;

    var base = excludeOwn
      ? items.filter(function (item) {
          return item && !isRussianItem(item) && !isTurkishItem(item) && !isKoreanItem(item);
        })
      : items.slice();

    if (isWorldAnimation && excludeAnime) {
      base = base.filter(function (item) {
        return item && item.original_language !== 'ja';
      });
    }

    if (opts.kids_mode) {
      var kidsLimit = Number(opts.kids_age_limit) || 12;
      var isSmallKid = kidsLimit <= 6;
      var kidsBlocked = isSmallKid
        ? { 99: 1, 27: 1, 53: 1, 80: 1, 10752: 1, 10768: 1, 10763: 1, 10764: 1, 10767: 1, 28: 1, 878: 1, 10759: 1, 10765: 1 }
        : { 99: 1, 27: 1, 53: 1, 80: 1, 10752: 1, 10768: 1, 10763: 1, 10764: 1, 10767: 1 };
      var kidsSafe = isSmallKid
        ? { 16: 1, 10751: 1, 10762: 1 }
        : { 16: 1, 10751: 1, 12: 1, 35: 1, 14: 1, 878: 1, 10762: 1, 10765: 1 };
      base = base.filter(function (item) {
        if (!item || item.adult) return false;
        var inlineAge = parseCertificationToMinAge(item.age_rating || item.pg || item.certification);
        if (inlineAge >= 0 && inlineAge > kidsLimit) return false;
        var g = Array.isArray(item.genre_ids) ? item.genre_ids : [];
        var hasSafe = false;
        for (var gi = 0; gi < g.length; gi++) {
          if (kidsBlocked[g[gi]]) return false;
          if (kidsSafe[g[gi]]) hasSafe = true;
        }
        return g.length === 0 || hasSafe;
      });
    }

    if (opts.best_12m_mode && opts.today_ymd && parseYmdParts(opts.today_ymd)) {
      var minYmd = formatDateOffsetCore(-365, opts.today_ymd);
      var maxYmd = String(opts.today_ymd);
      base = base.filter(function (item) {
        if (!item) return false;
        var dt = String(item.release_date || item.first_air_date || '').slice(0, 10);
        if (!dt) return true;
        return dt >= minYmd && dt <= maxYmd;
      });
    }

    if (subFilter) {
      base = applySubFilter(base, subFilter);
    }

    var ruTitled = base.filter(function (item) {
      return !!(item && item.poster_path && hasValidRuTitle(item));
    });

    var withRuOverview = ruTitled.filter(function (item) {
      return hasCyrillic(item.overview || '');
    });
    var chosen = ruTitled;
    if (withRuOverview.length >= (requireRuLoc ? 3 : 5)) {
      chosen = withRuOverview;
    } else {
      var withAnyOverview = ruTitled.filter(function (item) {
        return typeof item.overview === 'string' && item.overview.trim().length > 0;
      });
      if (withAnyOverview.length >= 3) chosen = withAnyOverview;
    }

    var ids = [];
    for (var k = 0; k < chosen.length; k++) {
      if (chosen[k] && chosen[k].id !== undefined && chosen[k].id !== null) {
        ids.push(chosen[k].id);
      }
    }
    return ids;
  }

  function runCoreSelfTest() {
    var checks = [];

    // 1. catalog_schema
    var schema = buildCatalogSchemaHeadless({ today_ymd: '2026-12-31', language: 'ru-RU' });
    if (!schema || schema.schema_version !== 1 || !Array.isArray(schema.rows) || schema.rows.length < 100) {
      throw new Error('selfTest failed: catalog_schema');
    }
    checks.push('catalog_schema');

    // 2. score_torrents
    var scored = scoreTorrentsHeadless([
      { idx: 0, title: 'Dune.Part.Two.2024.1080p.WEB-DL.Rus.Dub.mkv', size_bytes: 11811160064, seeders: 42, tracker: 'RuTracker', hash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
      { idx: 1, title: 'Dune.Part.Two.2024.CAMRip.mkv', size_bytes: 1500000000, seeders: 99, tracker: 'Rutor', hash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }
    ], { preset: 'optimal_1080', is_tv: false });
    if (!Array.isArray(scored) || scored.length !== 2 || scored[0].idx !== 0 || scored[0].quality_tag !== '1080p') {
      throw new Error('selfTest failed: score_torrents');
    }
    checks.push('score_torrents');

    // 3. parse_episode
    var ep = parseEpisodeInfoHeadless('Breaking.Bad.S02E05.1080p.LostFilm.mkv');
    if (!ep || ep.season !== 2 || ep.ep_from !== 5 || ep.ep_to !== 5 || ep.audio_tags.indexOf('LostFilm') === -1) {
      throw new Error('selfTest failed: parse_episode');
    }
    checks.push('parse_episode');

    // 4. build_quick_picks
    var qp = buildQuickPicksHeadless([
      { idx: 0, title: 'Movie.2024.1080p.Dub.mkv', size_bytes: 10000000000, seeders: 40, score: 10900, quality_tag: '1080p', audio_tags: ['Дубляж'], is_dv: false, is_hdr: false },
      { idx: 1, title: 'Movie.2024.2160p.SDR.Dub.mkv', size_bytes: 25000000000, seeders: 25, score: 10800, quality_tag: '4K', audio_tags: ['Дубляж'], is_dv: false, is_hdr: false }
    ], { preset: 'optimal_1080', is_tv: false });
    if (!Array.isArray(qp) || qp.length < 2 || qp[0].torrent_idx !== 0) {
      throw new Error('selfTest failed: build_quick_picks');
    }
    checks.push('build_quick_picks');

    // 5. filter_tmdb
    var filtered = filterTmdbItemsHeadless([
      { id: 101, title: 'Интерстеллар', original_language: 'en', origin_country: ['US'], poster_path: '/a.jpg', overview: 'Космическое путешествие' },
      { id: 102, title: 'No Cyrillic Title', original_language: 'en', origin_country: ['US'], poster_path: '/b.jpg', overview: 'English only' }
    ], { exclude_own: true, require_ru_loc: true }, { kids_mode: false });
    if (!Array.isArray(filtered) || filtered.length !== 1 || filtered[0] !== 101) {
      throw new Error('selfTest failed: filter_tmdb');
    }
    checks.push('filter_tmdb');

    // 6. age_rating
    var rating = parseAgeRatingHeadless({
      release_dates: { results: [{ iso_3166_1: 'RU', release_dates: [{ certification: '16+' }] }] }
    }, false);
    if (rating !== '16+') {
      throw new Error('selfTest failed: age_rating');
    }
    checks.push('age_rating');

    return {
      ok: true,
      api_version: CORE_API_VERSION,
      plugin_version: PLUGIN_VER_STR,
      checks: checks
    };
  }

  var TorsherCore = {
    api_version: CORE_API_VERSION,
    plugin_version: PLUGIN_VER_STR,
    getCatalogSchema: buildCatalogSchemaHeadless,
    scoreTorrents: scoreTorrentsHeadless,
    parseEpisodeInfo: parseEpisodeInfoHeadless,
    buildQuickPicks: buildQuickPicksHeadless,
    filterTmdbItems: filterTmdbItemsHeadless,
    parseAgeRating: parseAgeRatingHeadless,
    selfTest: runCoreSelfTest,
    _internal: {
      PLUGIN_ID: PLUGIN_ID,
      PLUGIN_VER: PLUGIN_VER,
      PLUGIN_VER_STR: PLUGIN_VER_STR,
      PLUGIN_VER_NUM: PLUGIN_VER_NUM,
      GENRE: GENRE,
      SCIFI_KEYWORDS_RE: SCIFI_KEYWORDS_RE,
      ANIME_GIRLS_BLOCK_RE: ANIME_GIRLS_BLOCK_RE,
      SHOWS_HUMOR_RE: SHOWS_HUMOR_RE,
      SHOWS_ENTERTAINMENT_RE: SHOWS_ENTERTAINMENT_RE,
      SHOWS_QUIZ_RE: SHOWS_QUIZ_RE,
      FANTASY_KEYWORDS_RE: FANTASY_KEYWORDS_RE,
      LEGACY_ROW_ID_MAP: LEGACY_ROW_ID_MAP,
      OLD_6_DEFAULT_COMBO_ROWS: OLD_6_DEFAULT_COMBO_ROWS,
      DEFAULT_COMBO_ROWS: DEFAULT_COMBO_ROWS,
      formatRowsCount: formatRowsCount,
      COMBO_PRESETS: COMBO_PRESETS,
      extractTorrentInfoHash: extractTorrentInfoHash,
      createCatalogEngine: createCatalogEngine,
      isRussianItem: isRussianItem,
      isTurkishItem: isTurkishItem,
      isKoreanItem: isKoreanItem,
      hasCyrillic: hasCyrillic,
      hasValidRuTitle: hasValidRuTitle,
      scoreSciFiFantasy: scoreSciFiFantasy,
      getItemSearchText: getItemSearchText,
      isSafeGirlsAnime: isSafeGirlsAnime,
      applySubFilter: applySubFilter,
      parseCertificationToMinAge: parseCertificationToMinAge,
      extractMinAgeFromTmdbRatings: extractMinAgeFromTmdbRatings,
      BEST_TORRENT_PRESETS: BEST_TORRENT_PRESETS,
      getBestPresetById: getBestPresetById,
      TRAVEL_MODE_PRESETS: TRAVEL_MODE_PRESETS,
      formatSizeGb: formatSizeGb,
      extractTorrentVoiceStudio: extractTorrentVoiceStudio,
      parseTorrentEpisodeInfo: parseTorrentEpisodeInfo,
      detectTvFromTorrentResults: detectTvFromTorrentResults,
      parseTorrentMeta: parseTorrentMeta,
      scoreTorrentCandidate: scoreTorrentCandidate
    }
  };

  if (root) {
    root.TorsherCore = TorsherCore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
// === TORSHER_CORE_END ===
