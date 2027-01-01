/**
 * Oil Empire AI - Bilingual Localization (Arabic RTL & English LTR)
 */
(function (global) {
  'use strict';

  const DICT = {
    ar: {
      app_title: 'إمبراطورية النفط 1899',
      app_subtitle: 'ملحمة التنقيب، الصالون، ومزادات البلدة',
      btn_new_game: 'حملة جديدة',
      btn_continue: 'متابعة الإمبراطورية',
      btn_how_to_play: 'دليل المنقّب',
      btn_lang: 'English',
      menu_tagline: 'نقّب بذكاء، اقتنِ حصص البلدة، واصبح العمدة',
      menu_feature_1: 'حفر تفاعلي تحت الأرض',
      menu_feature_2: 'طاقم الكشّاف والسمسار والمهندس',
      menu_feature_3: 'مزاد أراضٍ حي ضد 3 أباطرة نفط',
      menu_feature_4: 'عربات خيول ومصفاة وحصص البلدة',

      // Top HUD & Common
      season: 'الموسم',
      day: 'اليوم',
      cash: 'الرصيد',
      oil_stored: 'المخزون',
      refined_stored: 'المكرر',
      east_market: 'شركة الشرق',
      west_market: 'نفط الغرب',
      refined_price: 'الوقود المكرر',
      gas_label: 'الغاز',
      barrel_unit: 'برميل',
      lvl: 'مستوى',
      max_lvl: 'أقصى مستوى',
      cost: 'التكلفة',
      upgrade: 'ترقية',
      close: 'إغلاق',
      confirm: 'تأكيد',
      cancel: 'إلغاء',
      back_to_hub: 'العودة للمدينة',
      pause: 'إيقاف مؤقت',
      resume: 'استئناف',
      speed_1x: '1x',
      speed_2x: '2x',
      speed_3x: '3x',

      // Hub Tabs & Actions
      hub_title: 'شارع البلدة — موسم التنقيب',
      tab_auction: 'قاعة المزاد',
      tab_upgrades: 'الورشة',
      tab_agents: 'الصالون (الوكلاء)',
      tab_market: 'المصرف والعقود',
      tab_values: 'البنك والقيم',
      tab_rivals: 'ساحة المنافسين',
      btn_start_auction: 'دخول مزاد الأراضي',
      btn_enter_field: 'بدء الحفر في الحقل',

      // Auction
      auction_title: 'المزاد الحي لحقول النفط',
      auction_desc: 'نافس وكلاء الشركات المنافسة على أفضل قطعة أرض غنية بالنفط!',
      auction_current_bid: 'المزايدة الحالية',
      auction_highest_bidder: 'صاحب أعلى عرض',
      auction_you: 'شركتك',
      auction_bid_100: '+$250 مزايدة',
      auction_bid_500: '+$600 قفزة',
      auction_pass: 'انسحاب (انتظار قطعة أخرى)',
      auction_won: 'مبروك! فزت بقطعة الأرض: {parcel}',
      auction_lost: 'فاز المنافس {rival} بهذه القطعة!',
      auction_timer: 'الوقت المتبقي',
      parcel_richness: 'غنى المكمن',
      parcel_rock: 'صلابة الصخور',
      parcel_gas: 'احتمال الغاز',
      parcel_days: 'مدة الامتياز',

      // Regions
      reg_arabian_sands: 'رمال الصحراء الذهبية',
      reg_emerald_coast: 'الساحل الزمردي',
      reg_basalt_canyon: 'أخدود البازلت العميق',
      reg_salt_dome: 'القبة الملحية العتيقة',

      // Upgrades
      upg_drill_speed: 'رأس الحفر الماسي',
      upg_drill_speed_desc: 'يسرّع الحفر ويخترق الصخور الصلبة بسهولة.',
      upg_pipe_width: 'أنابيب الضغط العالي',
      upg_pipe_width_desc: 'يرفع تدفق النفط والغاز داخل الأنابيب ويمنع التسرب.',
      upg_seismic: 'رادار المسح الزلزالي',
      upg_seismic_desc: 'يكشف مكامن النفط والغاز الأعمق بدقة أعلى.',
      upg_silo: 'خزانات التخزين العملاقة',
      upg_silo_desc: 'يزيد سعة الصوامع لتنتظر ذروة أسعار السوق.',
      upg_refinery: 'تقنية التكرير المتقدمة',
      upg_refinery_desc: 'يحول النفط الخام إلى وقود مكرر بسعر مضاعف.',
      upg_tanker: 'أسطول الصهاريج السريع',
      upg_tanker_desc: 'يزيد سرعة وسعة شاحنات النقل للأسواق.',
      upg_eco: 'فلاتر البيئة والأمان',
      upg_eco_desc: 'يقلل التسربات ويرفع نقاط الاستدامة والسمعة.',

      // Values (القيم)
      values_title: 'لوحة القيم والاستدامة (ESG)',
      val_eco: 'الاستدامة البيئية',
      val_eco_desc: 'كلما ارتفعت، تحصل على إعفاءات ضريبية وعقود حكومية مميزة.',
      val_reputation: 'سمعة الشركة',
      val_reputation_desc: 'تزيد أسعار عقود التوريد وتجذب المستثمرين.',
      val_morale: 'معنويات العمال',
      val_morale_desc: 'تحسن سرعة الاستخراج وتقلل أعطال الحفارات.',
      val_efficiency: 'كفاءة الإنتاج',
      val_efficiency_desc: 'نسبة النفط المستخرج بنجاح دون هدر أو تسرب.',
      tax_bonus_info: 'خصم الضرائب الحالي: {bonus}%',

      // AI Agents (الوكلاء الأذكياء)
      agents_title: 'مركز قيادة الوكلاء الأذكياء',
      agent_geoScout: 'وكيل التنقيب الجيولوجي',
      agent_geoScout_desc: 'يفحص الأعماق بالرادار تلقائياً ويحدد أفضل مواقع الحفر والمكامن.',
      agent_marketTrader: 'وكيل التداول والبورصة',
      agent_marketTrader_desc: 'يراقب أسعار الشرق والغرب ويرسل الصهاريج تلقائياً عند ذروة السعر.',
      agent_opsEco: 'وكيل الصيانة والبيئة',
      agent_opsEco_desc: 'يصلح الأنابيب ويضبط الضغط ويمنع التسربات للحفاظ على قيمك.',
      agent_active: 'مُفعّل',
      agent_paused: 'متوقف',
      agent_strategy: 'الاستراتيجية',
      strat_aggressive: 'هجومي',
      strat_balanced: 'متوازن',
      strat_eco: 'بيئي مستدام',
      agent_log_title: 'سجل قرارات الوكلاء المباشر',
      agent_idle: 'جاهز لتلقي المهام...',
      agent_log_scan: 'أجرى مسحاً زلزالياً ورصد مكمناً جديداً!',
      agent_log_suggest: 'نشر إشارة تنقيب عند العمق {depth}م.',
      agent_log_sell: 'باع {barrels} برميل بسعر ذروة ${price} ({market})!',
      agent_log_refine: 'حوّل النفط للمصفاة لرفع القيمة بنسبة 85%.',
      agent_log_repair: 'أصلح ضغط الأنبوب ومنع تسرباً نفطياً!',
      agent_log_eco_boost: 'حسّن فلاتر الحقل (+{pts} نقطة بيئية).',

      // Rivals
      rival_golden_falcon: 'شركة الصقر الذهبي',
      rival_eco_petro: 'تكتل الطاقة الخضراء',
      rival_black_storm: 'شركة العاصفة السوداء',
      rival_net_worth: 'صافي الثروة',
      rival_barrels: 'الإنتاج',
      rival_eco: 'البيئة',

      // Field Tools
      tool_scan: 'كشّاف (Dowser)',
      tool_dowser: 'كشّاف النفط',
      tool_mole: 'حفّار الخُلد',
      tool_rig: 'برج الحفر',
      tool_pipe: 'مدّ أنبوب',
      tool_silo: 'خزان خشبي',
      tool_refinery: 'مصفاة',
      tool_sell_east: 'عربة للشرق',
      tool_sell_west: 'عربة للغرب',
      tool_refine_toggle: 'تكرير تلقائي',
      tool_repair: 'صمام / إصلاح',
      tool_end_season: 'إنهاء الحفر',
      field_hint_rig: 'اضغط على السطح لبناء برج حفر خشبي ($450)',
      field_hint_pipe: 'اسحب من البرج أو الأنبوب نحو النفط، واضغط على أي مفصل لفتح/إغلاق الصمام',
      field_hint_scan: 'اضغط على السطح لإرسال الكشّاف بعصاه للبحث عن النفط ($140)',
      field_hint_dowser: 'اضغط على السطح لإرسال الكشّاف بعصاه للبحث عن النفط ($140)',
      field_hint_mole: 'اضغط في باطن الأرض لإرسال الخُلد لحفر نفق وكشف المكامن والكنوز ($220)',
      field_hint_silo: 'اضغط على السطح لبناء خزان براميل خشبي ($350)',
      field_hint_refinery: 'اضغط على السطح لبناء مصفاة تكرير ($1200)',
      field_hint_repair: 'اضغط على أي تسرب أو نافورة نفط لإغلاقها فوراً ($150)',

      // Market & Contracts
      contracts_title: 'عقود التوريد والمواسم',
      contract_target: 'المطلوب: {barrels} برميل',
      contract_reward: 'مكافأة: +${reward} و +{rep} سمعة',
      contract_accept: 'قبول العقد',
      contract_active: 'عقد نشط',
      contract_done: 'تم الإنجاز!',

      // Events
      ev_opec_boom: 'طفرة أسعار عالمية! ارتفع الطلب على النفط بنسبة 40%.',
      ev_gas_surge: 'موجة طلب على الغاز الطبيعي! أسعار الغاز قفزت.',
      ev_sandstorm: 'عاصفة رملية! تباطؤ طفيف في شاحنات النقل.',
      ev_eco_audit: 'تفتيش بيئي مفاجئ! الشركات ذات السمعة العالية تحصل على منحة.',
      ev_spill_alert: 'تحذير ضغط عالٍ! تسرب نفطي يهدد السمعة البيئية.',

      // Season Report
      report_title: 'التقرير المالي للموسم {season}',
      report_profit: 'صافي أرباح الموسم',
      report_extracted: 'النفط المستخرج',
      report_refined: 'الوقود المكرر',
      report_eco_bonus: 'منحة الاستدامة والقيم',
      report_depletion_bonus: 'مكافأة استخراج كل النفط',
      report_early_bonus: 'مكافأة الإنهاء المبكر',
      report_tax: 'الضرائب المدفوعة',
      report_next_season: 'الانتقال للموسم التالي',
      shares_label: 'حصتك في البلدة',
      btn_buy_share: 'شراء +2% حصة',
      mayor_goal: 'الهدف: 51% لتصبح عمدة البلدة',
      mayor_crowned: 'تُوّجت عمدةً لبلدة النفط!',
      rival_shares: 'الحصة',
      town_street_hint: 'اضغط على أي مبنى في الشارع لدخوله',

      // Tutorial
      tutorial_title: 'كيف تبني إمبراطورية النفط الأسطورية؟',
      tutorial_body:
        '1. ادخل مزاد الأراضي ونافس وكلاء الشركات الثلاث على أغنى حقل.\n' +
        '2. في الحقل: استخدم المسح الزلزالي لكشف المكامن الذهبية، ثم ابنِ حفاراً على السطح ومدّ الأنابيب بالسحب نحو المكامن!\n' +
        '3. ابنِ المصفاة لتحويل النفط الخام إلى وقود مكرر بسعر شبه مضاعف، واستخدم الخزانات لانتظار ذروة البورصة.\n' +
        '4. فعّل وكلاء الذكاء الاصطناعي الثلاثة ليساعدوك في التنقيب، والبيع بأعلى سعر، وحماية البيئة والقيم!\n' +
        '5. حافظ على الاستدامة البيئية والسمعة لتحصل على خصومات ضريبية وعقود ضخمة.'
    },
    en: {
      app_title: 'Oil Empire 1899',
      app_subtitle: 'Frontier Drilling, Auctions & Town Baron Sim',
      btn_new_game: 'New Campaign',
      btn_continue: 'Continue Empire',
      btn_how_to_play: 'Prospector Guide',
      btn_lang: 'العربية',
      menu_tagline: 'Drill deep, win land auctions, claim the Mayor chair',
      menu_feature_1: 'Interactive 2D Underground Drilling',
      menu_feature_2: 'Specialist Crew: Scout, Broker & Engineer',
      menu_feature_3: 'Live Auctions vs 3 Rival Oil Barons',
      menu_feature_4: 'Horse Wagons, Brick Refinery & Town Shares',

      season: 'Season',
      day: 'Day',
      cash: 'Cash',
      oil_stored: 'Crude',
      refined_stored: 'Refined',
      east_market: 'East Corp',
      west_market: 'West Oil',
      refined_price: 'Refined Fuel',
      gas_label: 'Gas',
      barrel_unit: 'bbl',
      lvl: 'Lv.',
      max_lvl: 'MAX',
      cost: 'Cost',
      upgrade: 'Upgrade',
      close: 'Close',
      confirm: 'Confirm',
      cancel: 'Cancel',
      back_to_hub: 'Town Hub',
      pause: 'Pause',
      resume: 'Resume',
      speed_1x: '1x',
      speed_2x: '2x',
      speed_3x: '3x',

      hub_title: 'Oil Rush Town — 1899',
      tab_auction: 'Auction Hall',
      tab_upgrades: 'Workshop',
      tab_agents: 'Saloon (Crew)',
      tab_market: 'Exchange & Contracts',
      tab_values: 'Bank & Values',
      tab_rivals: 'Tycoon Arena',
      btn_start_auction: 'Enter Land Auction',
      btn_enter_field: 'Start Drilling Field',

      auction_title: 'Live Oil Parcel Auction',
      auction_desc: 'Outbid rival AI tycoons for the richest oil concession!',
      auction_current_bid: 'Current Bid',
      auction_highest_bidder: 'Highest Bidder',
      auction_you: 'Your Corp',
      auction_bid_100: '+$250 Bid',
      auction_bid_500: '+$600 Jump',
      auction_pass: 'Pass (Skip Parcel)',
      auction_won: 'Won Concession: {parcel}!',
      auction_lost: '{rival} won this parcel!',
      auction_timer: 'Time Left',
      parcel_richness: 'Richness',
      parcel_rock: 'Rock Hardness',
      parcel_gas: 'Gas Potential',
      parcel_days: 'Lease Days',

      reg_arabian_sands: 'Golden Arabian Sands',
      reg_emerald_coast: 'Emerald Coast Shelf',
      reg_basalt_canyon: 'Deep Basalt Canyon',
      reg_salt_dome: 'Ancient Salt Dome',

      upg_drill_speed: 'Diamond Drill Bit',
      upg_drill_speed_desc: 'Drills faster and pierces hard bedrock.',
      upg_pipe_width: 'High-Pressure Pipes',
      upg_pipe_width_desc: 'Boosts oil/gas flow and prevents bursts.',
      upg_seismic: 'Seismic Radar Array',
      upg_seismic_desc: 'Reveals deeper oil and gas pockets accurately.',
      upg_silo: 'Mega Storage Silos',
      upg_silo_desc: 'Store more crude to wait for peak prices.',
      upg_refinery: 'Catalytic Refinery',
      upg_refinery_desc: 'Refines crude into high-value fuel (1.85x+).',
      upg_tanker: 'Turbo Tanker Fleet',
      upg_tanker_desc: 'Faster, larger trucks to East & West markets.',
      upg_eco: 'Eco & Safety Scrubbers',
      upg_eco_desc: 'Prevents spills and boosts Eco & Reputation.',

      values_title: 'Corporate Values & ESG Dashboard',
      val_eco: 'Eco Sustainability',
      val_eco_desc: 'Higher eco score lowers taxes and unlocks VIP grants.',
      val_reputation: 'Reputation',
      val_reputation_desc: 'Increases contract bonuses and market trust.',
      val_morale: 'Worker Morale',
      val_morale_desc: 'Improves rig speed and prevents downtime.',
      val_efficiency: 'Extraction Efficiency',
      val_efficiency_desc: 'Ratio of oil extracted cleanly without waste.',
      tax_bonus_info: 'Current Tax Discount: {bonus}%',

      agents_title: 'AI Agents Command Center',
      agent_geoScout: 'Geo-Scout Agent',
      agent_geoScout_desc: 'Auto-runs seismic scans and highlights rich reservoirs.',
      agent_marketTrader: 'Market Trader Agent',
      agent_marketTrader_desc: 'Tracks East/West prices and sells at peak spikes.',
      agent_opsEco: 'Ops & Eco Agent',
      agent_opsEco_desc: 'Repairs leaks, balances pressure, and protects ESG values.',
      agent_active: 'ACTIVE',
      agent_paused: 'PAUSED',
      agent_strategy: 'Strategy',
      strat_aggressive: 'Aggressive',
      strat_balanced: 'Balanced',
      strat_eco: 'Eco-First',
      agent_log_title: 'Live Agent Decision Feed',
      agent_idle: 'Standing by for orders...',
      agent_log_scan: 'Ran seismic pulse and spotted a reservoir!',
      agent_log_suggest: 'Marked optimal drill target at {depth}m.',
      agent_log_sell: 'Sold {barrels} bbl at peak ${price} ({market})!',
      agent_log_refine: 'Routed crude to Refinery for +85% value.',
      agent_log_repair: 'Sealed pipeline pressure leak before spill!',
      agent_log_eco_boost: 'Optimized eco scrubbers (+{pts} Eco Score).',

      rival_golden_falcon: 'Golden Falcon Corp',
      rival_eco_petro: 'EcoPetro Syndicate',
      rival_black_storm: 'BlackStorm Drilling',
      rival_net_worth: 'Net Worth',
      rival_barrels: 'Output',
      rival_eco: 'Eco',

      tool_scan: 'Dowser',
      tool_dowser: 'Dowser',
      tool_mole: 'Mole',
      tool_rig: 'Derrick',
      tool_pipe: 'Lay Pipe',
      tool_silo: 'Wood Silo',
      tool_refinery: 'Refinery',
      tool_sell_east: 'Wagon East',
      tool_sell_west: 'Wagon West',
      tool_refine_toggle: 'Auto-Refine',
      tool_repair: 'Seal / Valve',
      tool_end_season: 'End Lease',
      field_hint_rig: 'Tap ground surface to build a Wooden Derrick ($450)',
      field_hint_pipe: 'Drag from Derrick/Pipe toward oil; tap any pipe joint to toggle Valve!',
      field_hint_scan: 'Tap surface to send a Dowser walking with a dowsing rod ($140)',
      field_hint_dowser: 'Tap surface to send a Dowser walking with a dowsing rod ($140)',
      field_hint_mole: 'Tap underground to send a Mole digging & revealing pockets ($220)',
      field_hint_silo: 'Tap surface to build a Wooden Storage Silo ($350)',
      field_hint_refinery: 'Tap surface to build a Brick Refinery ($1200)',
      field_hint_repair: 'Tap any leak or oil gusher to seal it ($150)',

      contracts_title: 'Supply Contracts',
      contract_target: 'Target: {barrels} bbl',
      contract_reward: 'Reward: +${reward} & +{rep} Rep',
      contract_accept: 'Accept Contract',
      contract_active: 'Active',
      contract_done: 'Completed!',

      ev_opec_boom: 'Global Demand Surge! Crude oil prices jumped +40%.',
      ev_gas_surge: 'Natural Gas Spike! Gas-boosted wells pay extra.',
      ev_sandstorm: 'Desert Sandstorm! Tanker speed slightly reduced.',
      ev_eco_audit: 'Surprise Eco Audit! High-ESG companies earn a green grant.',
      ev_spill_alert: 'High Pressure Warning! Seal the leak to save Eco Score.',

      report_title: 'Season {season} Financial Report',
      report_profit: 'Season Net Profit',
      report_extracted: 'Crude Extracted',
      report_refined: 'Fuel Refined',
      report_eco_bonus: 'ESG & Values Bonus',
      report_depletion_bonus: 'All Oil Depleted Bonus',
      report_early_bonus: 'Early Withdrawal Bonus',
      report_tax: 'Taxes Paid',
      report_next_season: 'Advance to Next Season',
      shares_label: 'Town Shares',
      btn_buy_share: 'Buy +2% Share',
      mayor_goal: 'Goal: 51% to become Town Mayor',
      mayor_crowned: 'Crowned Mayor of Oil Town!',
      rival_shares: 'Share',
      town_street_hint: 'Tap any building along the street to enter',

      tutorial_title: 'How to Build a Legendary Oil Empire',
      tutorial_body:
        '1. Compete against 3 AI Rival Corporations in the Land Auction.\n' +
        '2. On the Drilling Field: use Seismic Scan to spot oil/gas pockets, place Rigs on the surface, and drag Pipes down to reservoirs.\n' +
        '3. Build a Refinery to turn Crude into 1.85x value Fuel, and Silos to wait for price spikes.\n' +
        '4. Command your 3 AI Agents to auto-scan, sell at peak markets, and prevent spills.\n' +
        '5. Maintain high Eco Score & Reputation for lower taxes and VIP contracts!'
    }
  };

  let currentLang = 'ar';

  function setLang(lang) {
    currentLang = lang === 'en' ? 'en' : 'ar';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    applyTranslations();
  }

  function getLang() {
    return currentLang;
  }

  function t(key, params) {
    const table = DICT[currentLang] || DICT.ar;
    let str = table[key] || DICT.en[key] || key;
    if (params) {
      Object.keys(params).forEach(k => {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), params[k]);
      });
    }
    return str;
  }

  function applyTranslations() {
    const els = document.querySelectorAll('[data-i18n]');
    els.forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key) {
        el.textContent = t(key);
      }
    });
  }

  global.OilI18n = {
    setLang,
    getLang,
    t,
    applyTranslations
  };
})(window);
