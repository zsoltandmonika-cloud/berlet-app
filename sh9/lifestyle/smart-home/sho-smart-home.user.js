// ==UserScript==
// @name         SHO Google Home – Golden Mobile Pilot
// @namespace    sho.local
// @version      1.4.1
// @description  SHO Golden Tiles + compact mobile shell; native controls unchanged
// @match        https://home.google.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// @updateURL    https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-smart-home.user.js
// @downloadURL  https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/sho-smart-home.user.js
// ==/UserScript==

// Golden Skin v0.5.1, original baseline except own dock exclusion.
if (location.origin === "https://home.google.com") {
GM_addStyle("/* SHO Quiet Luxury — visual layer only. No replacement controls. */\nhtml[data-sho-home=\"on\"] {\n  color-scheme: dark;\n  background: #0a111d !important;\n}\nhtml[data-sho-home=\"on\"] body {\n  background: radial-gradient(ellipse at 92% 0%, #234d4177 0%, transparent 42%),\n              radial-gradient(ellipse at 5% 5%, #765b3130 0%, transparent 35%),\n              #0a111d !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"shell\"] {\n  background: transparent !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"header\"] {\n  background: linear-gradient(110deg, #1d2b37, #10232b) !important;\n  border-bottom: 1px solid #d5af6c45 !important;\n  box-shadow: inset 0 1px #ffffff0b, 0 6px 20px #0003 !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"] {\n  border-radius: 20px !important;\n  box-shadow: inset 0 0 0 1px #d5af6c58, inset 0 1px #ffffff10, 0 5px 15px #0004 !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-neutral=\"yes\"] {\n  background: linear-gradient(132deg, #263846, #13232e 62%, #101e2b) !important;\n  color: #eef4f5 !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"]:focus-visible {\n  outline: 2px solid #f1d59d !important;\n  outline-offset: 3px !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"heading\"] {\n  color: #e9cb92 !important;\n  letter-spacing: .015em;\n}\n\n/* Light state is read from existing controls, never guessed from brightness alone. */\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"off\"] {\n  background: linear-gradient(135deg,#151e2a,#0b1420 75%) !important;\n  color:#b5c3cf !important;\n  box-shadow:inset 0 0 0 1px #b49a6840,0 5px 15px #0005 !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"] {\n  background: radial-gradient(ellipse at 86% 0%,rgba(255,215,145,var(--sho-lamp-glow,.25)),transparent 80%),linear-gradient(135deg,#4c402c,#253039 65%,#182631) !important;\n  color:#fff5e0 !important;\n  box-shadow:inset 0 0 0 1px #f4d18aa0,inset 0 1px #fff3,0 0 17px rgba(238,188,99,var(--sho-lamp-halo,.20)) !important;\n}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"] [data-sho-dimmer=\"yes\"] {accent-color:#f1ca83 !important;}\n\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"0\"]{--sho-lamp-glow:0.100;--sho-lamp-halo:0.080}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"1\"]{--sho-lamp-glow:0.124;--sho-lamp-halo:0.093}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"2\"]{--sho-lamp-glow:0.149;--sho-lamp-halo:0.107}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"3\"]{--sho-lamp-glow:0.173;--sho-lamp-halo:0.120}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"4\"]{--sho-lamp-glow:0.198;--sho-lamp-halo:0.134}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"5\"]{--sho-lamp-glow:0.223;--sho-lamp-halo:0.148}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"6\"]{--sho-lamp-glow:0.247;--sho-lamp-halo:0.161}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"7\"]{--sho-lamp-glow:0.271;--sho-lamp-halo:0.174}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"8\"]{--sho-lamp-glow:0.296;--sho-lamp-halo:0.188}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"9\"]{--sho-lamp-glow:0.321;--sho-lamp-halo:0.202}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"10\"]{--sho-lamp-glow:0.345;--sho-lamp-halo:0.215}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"11\"]{--sho-lamp-glow:0.369;--sho-lamp-halo:0.229}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"12\"]{--sho-lamp-glow:0.394;--sho-lamp-halo:0.242}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"13\"]{--sho-lamp-glow:0.418;--sho-lamp-halo:0.256}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"14\"]{--sho-lamp-glow:0.443;--sho-lamp-halo:0.269}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"15\"]{--sho-lamp-glow:0.468;--sho-lamp-halo:0.283}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"16\"]{--sho-lamp-glow:0.492;--sho-lamp-halo:0.296}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"17\"]{--sho-lamp-glow:0.516;--sho-lamp-halo:0.309}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"18\"]{--sho-lamp-glow:0.541;--sho-lamp-halo:0.323}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"19\"]{--sho-lamp-glow:0.566;--sho-lamp-halo:0.337}\nhtml[data-sho-home=\"on\"] [data-sho-brightness=\"20\"]{--sho-lamp-glow:0.590;--sho-lamp-halo:0.350}\n\n\n/* Open Room Layout: existing sibling device nodes only; no clone, move or new device controls. */\n[data-sho-room-grid=\"yes\"]{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(142px,calc((100% - 60px)/6))),1fr))!important;gap:12px!important;align-items:start!important;min-width:0!important;width:100%!important;max-width:100%!important}\n[data-sho-room-item=\"yes\"]{min-width:0!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important;margin:0!important}\n[data-sho-room-item=\"yes\"] [data-sho-surface=\"card\"]{min-width:0!important;max-width:100%!important;width:100%!important;box-sizing:border-box!important}\n[data-sho-room-open=\"yes\"]>summary{list-style:none!important;cursor:default!important;color:#e9cb92!important;letter-spacing:.025em}\n[data-sho-room-open=\"yes\"]>summary::-webkit-details-marker{display:none!important}\n[data-sho-room-open=\"yes\"]>summary::marker{content:\"\"}\n[data-sho-surface=\"card\"][data-sho-light=\"on\"]{border-color:rgba(244,209,138,.72)!important}\n[data-sho-surface=\"card\"][data-sho-light=\"off\"]{border-color:rgba(180,154,104,.24)!important}\n@media(prefers-reduced-motion:no-preference){[data-sho-surface=\"card\"]{transition:background .18s ease,box-shadow .18s ease,border-color .18s ease}}\n\n/* Exact native light brightness; visual only, never modify slider width or events. */\n[data-sho-percent=\"0\"]{--sho-lamp-glow:0.1000;--sho-lamp-halo:0.0800}\n[data-sho-percent=\"1\"]{--sho-lamp-glow:0.1049;--sho-lamp-halo:0.0827}\n[data-sho-percent=\"2\"]{--sho-lamp-glow:0.1098;--sho-lamp-halo:0.0854}\n[data-sho-percent=\"3\"]{--sho-lamp-glow:0.1147;--sho-lamp-halo:0.0881}\n[data-sho-percent=\"4\"]{--sho-lamp-glow:0.1196;--sho-lamp-halo:0.0908}\n[data-sho-percent=\"5\"]{--sho-lamp-glow:0.1245;--sho-lamp-halo:0.0935}\n[data-sho-percent=\"6\"]{--sho-lamp-glow:0.1294;--sho-lamp-halo:0.0962}\n[data-sho-percent=\"7\"]{--sho-lamp-glow:0.1343;--sho-lamp-halo:0.0989}\n[data-sho-percent=\"8\"]{--sho-lamp-glow:0.1392;--sho-lamp-halo:0.1016}\n[data-sho-percent=\"9\"]{--sho-lamp-glow:0.1441;--sho-lamp-halo:0.1043}\n[data-sho-percent=\"10\"]{--sho-lamp-glow:0.1490;--sho-lamp-halo:0.1070}\n[data-sho-percent=\"11\"]{--sho-lamp-glow:0.1539;--sho-lamp-halo:0.1097}\n[data-sho-percent=\"12\"]{--sho-lamp-glow:0.1588;--sho-lamp-halo:0.1124}\n[data-sho-percent=\"13\"]{--sho-lamp-glow:0.1637;--sho-lamp-halo:0.1151}\n[data-sho-percent=\"14\"]{--sho-lamp-glow:0.1686;--sho-lamp-halo:0.1178}\n[data-sho-percent=\"15\"]{--sho-lamp-glow:0.1735;--sho-lamp-halo:0.1205}\n[data-sho-percent=\"16\"]{--sho-lamp-glow:0.1784;--sho-lamp-halo:0.1232}\n[data-sho-percent=\"17\"]{--sho-lamp-glow:0.1833;--sho-lamp-halo:0.1259}\n[data-sho-percent=\"18\"]{--sho-lamp-glow:0.1882;--sho-lamp-halo:0.1286}\n[data-sho-percent=\"19\"]{--sho-lamp-glow:0.1931;--sho-lamp-halo:0.1313}\n[data-sho-percent=\"20\"]{--sho-lamp-glow:0.1980;--sho-lamp-halo:0.1340}\n[data-sho-percent=\"21\"]{--sho-lamp-glow:0.2029;--sho-lamp-halo:0.1367}\n[data-sho-percent=\"22\"]{--sho-lamp-glow:0.2078;--sho-lamp-halo:0.1394}\n[data-sho-percent=\"23\"]{--sho-lamp-glow:0.2127;--sho-lamp-halo:0.1421}\n[data-sho-percent=\"24\"]{--sho-lamp-glow:0.2176;--sho-lamp-halo:0.1448}\n[data-sho-percent=\"25\"]{--sho-lamp-glow:0.2225;--sho-lamp-halo:0.1475}\n[data-sho-percent=\"26\"]{--sho-lamp-glow:0.2274;--sho-lamp-halo:0.1502}\n[data-sho-percent=\"27\"]{--sho-lamp-glow:0.2323;--sho-lamp-halo:0.1529}\n[data-sho-percent=\"28\"]{--sho-lamp-glow:0.2372;--sho-lamp-halo:0.1556}\n[data-sho-percent=\"29\"]{--sho-lamp-glow:0.2421;--sho-lamp-halo:0.1583}\n[data-sho-percent=\"30\"]{--sho-lamp-glow:0.2470;--sho-lamp-halo:0.1610}\n[data-sho-percent=\"31\"]{--sho-lamp-glow:0.2519;--sho-lamp-halo:0.1637}\n[data-sho-percent=\"32\"]{--sho-lamp-glow:0.2568;--sho-lamp-halo:0.1664}\n[data-sho-percent=\"33\"]{--sho-lamp-glow:0.2617;--sho-lamp-halo:0.1691}\n[data-sho-percent=\"34\"]{--sho-lamp-glow:0.2666;--sho-lamp-halo:0.1718}\n[data-sho-percent=\"35\"]{--sho-lamp-glow:0.2715;--sho-lamp-halo:0.1745}\n[data-sho-percent=\"36\"]{--sho-lamp-glow:0.2764;--sho-lamp-halo:0.1772}\n[data-sho-percent=\"37\"]{--sho-lamp-glow:0.2813;--sho-lamp-halo:0.1799}\n[data-sho-percent=\"38\"]{--sho-lamp-glow:0.2862;--sho-lamp-halo:0.1826}\n[data-sho-percent=\"39\"]{--sho-lamp-glow:0.2911;--sho-lamp-halo:0.1853}\n[data-sho-percent=\"40\"]{--sho-lamp-glow:0.2960;--sho-lamp-halo:0.1880}\n[data-sho-percent=\"41\"]{--sho-lamp-glow:0.3009;--sho-lamp-halo:0.1907}\n[data-sho-percent=\"42\"]{--sho-lamp-glow:0.3058;--sho-lamp-halo:0.1934}\n[data-sho-percent=\"43\"]{--sho-lamp-glow:0.3107;--sho-lamp-halo:0.1961}\n[data-sho-percent=\"44\"]{--sho-lamp-glow:0.3156;--sho-lamp-halo:0.1988}\n[data-sho-percent=\"45\"]{--sho-lamp-glow:0.3205;--sho-lamp-halo:0.2015}\n[data-sho-percent=\"46\"]{--sho-lamp-glow:0.3254;--sho-lamp-halo:0.2042}\n[data-sho-percent=\"47\"]{--sho-lamp-glow:0.3303;--sho-lamp-halo:0.2069}\n[data-sho-percent=\"48\"]{--sho-lamp-glow:0.3352;--sho-lamp-halo:0.2096}\n[data-sho-percent=\"49\"]{--sho-lamp-glow:0.3401;--sho-lamp-halo:0.2123}\n[data-sho-percent=\"50\"]{--sho-lamp-glow:0.3450;--sho-lamp-halo:0.2150}\n[data-sho-percent=\"51\"]{--sho-lamp-glow:0.3499;--sho-lamp-halo:0.2177}\n[data-sho-percent=\"52\"]{--sho-lamp-glow:0.3548;--sho-lamp-halo:0.2204}\n[data-sho-percent=\"53\"]{--sho-lamp-glow:0.3597;--sho-lamp-halo:0.2231}\n[data-sho-percent=\"54\"]{--sho-lamp-glow:0.3646;--sho-lamp-halo:0.2258}\n[data-sho-percent=\"55\"]{--sho-lamp-glow:0.3695;--sho-lamp-halo:0.2285}\n[data-sho-percent=\"56\"]{--sho-lamp-glow:0.3744;--sho-lamp-halo:0.2312}\n[data-sho-percent=\"57\"]{--sho-lamp-glow:0.3793;--sho-lamp-halo:0.2339}\n[data-sho-percent=\"58\"]{--sho-lamp-glow:0.3842;--sho-lamp-halo:0.2366}\n[data-sho-percent=\"59\"]{--sho-lamp-glow:0.3891;--sho-lamp-halo:0.2393}\n[data-sho-percent=\"60\"]{--sho-lamp-glow:0.3940;--sho-lamp-halo:0.2420}\n[data-sho-percent=\"61\"]{--sho-lamp-glow:0.3989;--sho-lamp-halo:0.2447}\n[data-sho-percent=\"62\"]{--sho-lamp-glow:0.4038;--sho-lamp-halo:0.2474}\n[data-sho-percent=\"63\"]{--sho-lamp-glow:0.4087;--sho-lamp-halo:0.2501}\n[data-sho-percent=\"64\"]{--sho-lamp-glow:0.4136;--sho-lamp-halo:0.2528}\n[data-sho-percent=\"65\"]{--sho-lamp-glow:0.4185;--sho-lamp-halo:0.2555}\n[data-sho-percent=\"66\"]{--sho-lamp-glow:0.4234;--sho-lamp-halo:0.2582}\n[data-sho-percent=\"67\"]{--sho-lamp-glow:0.4283;--sho-lamp-halo:0.2609}\n[data-sho-percent=\"68\"]{--sho-lamp-glow:0.4332;--sho-lamp-halo:0.2636}\n[data-sho-percent=\"69\"]{--sho-lamp-glow:0.4381;--sho-lamp-halo:0.2663}\n[data-sho-percent=\"70\"]{--sho-lamp-glow:0.4430;--sho-lamp-halo:0.2690}\n[data-sho-percent=\"71\"]{--sho-lamp-glow:0.4479;--sho-lamp-halo:0.2717}\n[data-sho-percent=\"72\"]{--sho-lamp-glow:0.4528;--sho-lamp-halo:0.2744}\n[data-sho-percent=\"73\"]{--sho-lamp-glow:0.4577;--sho-lamp-halo:0.2771}\n[data-sho-percent=\"74\"]{--sho-lamp-glow:0.4626;--sho-lamp-halo:0.2798}\n[data-sho-percent=\"75\"]{--sho-lamp-glow:0.4675;--sho-lamp-halo:0.2825}\n[data-sho-percent=\"76\"]{--sho-lamp-glow:0.4724;--sho-lamp-halo:0.2852}\n[data-sho-percent=\"77\"]{--sho-lamp-glow:0.4773;--sho-lamp-halo:0.2879}\n[data-sho-percent=\"78\"]{--sho-lamp-glow:0.4822;--sho-lamp-halo:0.2906}\n[data-sho-percent=\"79\"]{--sho-lamp-glow:0.4871;--sho-lamp-halo:0.2933}\n[data-sho-percent=\"80\"]{--sho-lamp-glow:0.4920;--sho-lamp-halo:0.2960}\n[data-sho-percent=\"81\"]{--sho-lamp-glow:0.4969;--sho-lamp-halo:0.2987}\n[data-sho-percent=\"82\"]{--sho-lamp-glow:0.5018;--sho-lamp-halo:0.3014}\n[data-sho-percent=\"83\"]{--sho-lamp-glow:0.5067;--sho-lamp-halo:0.3041}\n[data-sho-percent=\"84\"]{--sho-lamp-glow:0.5116;--sho-lamp-halo:0.3068}\n[data-sho-percent=\"85\"]{--sho-lamp-glow:0.5165;--sho-lamp-halo:0.3095}\n[data-sho-percent=\"86\"]{--sho-lamp-glow:0.5214;--sho-lamp-halo:0.3122}\n[data-sho-percent=\"87\"]{--sho-lamp-glow:0.5263;--sho-lamp-halo:0.3149}\n[data-sho-percent=\"88\"]{--sho-lamp-glow:0.5312;--sho-lamp-halo:0.3176}\n[data-sho-percent=\"89\"]{--sho-lamp-glow:0.5361;--sho-lamp-halo:0.3203}\n[data-sho-percent=\"90\"]{--sho-lamp-glow:0.5410;--sho-lamp-halo:0.3230}\n[data-sho-percent=\"91\"]{--sho-lamp-glow:0.5459;--sho-lamp-halo:0.3257}\n[data-sho-percent=\"92\"]{--sho-lamp-glow:0.5508;--sho-lamp-halo:0.3284}\n[data-sho-percent=\"93\"]{--sho-lamp-glow:0.5557;--sho-lamp-halo:0.3311}\n[data-sho-percent=\"94\"]{--sho-lamp-glow:0.5606;--sho-lamp-halo:0.3338}\n[data-sho-percent=\"95\"]{--sho-lamp-glow:0.5655;--sho-lamp-halo:0.3365}\n[data-sho-percent=\"96\"]{--sho-lamp-glow:0.5704;--sho-lamp-halo:0.3392}\n[data-sho-percent=\"97\"]{--sho-lamp-glow:0.5753;--sho-lamp-halo:0.3419}\n[data-sho-percent=\"98\"]{--sho-lamp-glow:0.5802;--sho-lamp-halo:0.3446}\n[data-sho-percent=\"99\"]{--sho-lamp-glow:0.5851;--sho-lamp-halo:0.3473}\n[data-sho-percent=\"100\"]{--sho-lamp-glow:0.5900;--sho-lamp-halo:0.3500}\n[data-sho-light=\"on\"].slider-LIGHT > .slider[data-sho-dimmer=\"yes\"]{background-color:rgba(225,183,105,.18)!important}\n\nhtml[data-sho-home=\"on\"] body {background:radial-gradient(ellipse at 90% 0%,#393226,transparent 45%),linear-gradient(145deg,#17212d,#0b111b)!important;}\n\n/* v0.5: Quiet Luxury polish. Native controls, dimensions and hit targets remain untouched. */\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"header\"] {background:linear-gradient(110deg,#202936,#131b25 72%,#2d2925)!important;border-bottom:1px solid #c7a36455!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"] {border-radius:20px!important;box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-border,.60)),inset 0 1px #ffffff0e,0 6px 16px #0003!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-neutral=\"yes\"] {background:linear-gradient(145deg,#222b36,#121923)!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"off\"] {background:linear-gradient(145deg,#1b232e,#0e151f)!important;color:#bdc6cf!important;box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-off-border,.53)),0 5px 15px #0004!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"] {background:radial-gradient(ellipse at 82% 0%,rgba(244,199,112,var(--sho-lamp-glow,.25)),transparent 86%),linear-gradient(145deg,#252c35,#131b25)!important;color:#fff4df!important;box-shadow:inset 0 0 0 1px rgba(238,199,128,max(var(--sho-ota-on-floor,.55),var(--sho-border-glow,.60))),inset 0 1px #fff2,0 0 18px rgba(238,188,99,var(--sho-lamp-halo,.13))!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"].slider-LIGHT > .slider[data-sho-dimmer=\"yes\"] {background-color:rgba(225,183,105,.09)!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"] .content .title {color:#fff4df!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"][data-sho-light=\"on\"] .content .subtitle {color:#f2d394!important;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"heading\"] {color:#e9cb92!important;letter-spacing:.025em;}\nhtml[data-sho-home=\"on\"] [data-sho-surface=\"card\"]:focus-visible {outline:2px solid #f1d59d!important;outline-offset:3px!important;}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"0\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0250;--sho-lamp-halo:0.0200;--sho-border-glow:0.2500}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"1\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0307;--sho-lamp-halo:0.0222;--sho-border-glow:0.2555}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"2\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0363;--sho-lamp-halo:0.0244;--sho-border-glow:0.2610}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"3\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0420;--sho-lamp-halo:0.0266;--sho-border-glow:0.2665}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"4\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0476;--sho-lamp-halo:0.0288;--sho-border-glow:0.2720}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"5\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0532;--sho-lamp-halo:0.0310;--sho-border-glow:0.2775}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"6\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0589;--sho-lamp-halo:0.0332;--sho-border-glow:0.2830}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"7\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0645;--sho-lamp-halo:0.0354;--sho-border-glow:0.2885}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"8\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0702;--sho-lamp-halo:0.0376;--sho-border-glow:0.2940}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"9\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0759;--sho-lamp-halo:0.0398;--sho-border-glow:0.2995}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"10\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0815;--sho-lamp-halo:0.0420;--sho-border-glow:0.3050}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"11\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0872;--sho-lamp-halo:0.0442;--sho-border-glow:0.3105}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"12\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0928;--sho-lamp-halo:0.0464;--sho-border-glow:0.3160}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"13\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.0985;--sho-lamp-halo:0.0486;--sho-border-glow:0.3215}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"14\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1041;--sho-lamp-halo:0.0508;--sho-border-glow:0.3270}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"15\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1097;--sho-lamp-halo:0.0530;--sho-border-glow:0.3325}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"16\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1154;--sho-lamp-halo:0.0552;--sho-border-glow:0.3380}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"17\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1210;--sho-lamp-halo:0.0574;--sho-border-glow:0.3435}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"18\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1267;--sho-lamp-halo:0.0596;--sho-border-glow:0.3490}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"19\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1323;--sho-lamp-halo:0.0618;--sho-border-glow:0.3545}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"20\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1380;--sho-lamp-halo:0.0640;--sho-border-glow:0.3600}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"21\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1436;--sho-lamp-halo:0.0662;--sho-border-glow:0.3655}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"22\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1493;--sho-lamp-halo:0.0684;--sho-border-glow:0.3710}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"23\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1549;--sho-lamp-halo:0.0706;--sho-border-glow:0.3765}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"24\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1606;--sho-lamp-halo:0.0728;--sho-border-glow:0.3820}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"25\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1662;--sho-lamp-halo:0.0750;--sho-border-glow:0.3875}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"26\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1719;--sho-lamp-halo:0.0772;--sho-border-glow:0.3930}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"27\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1775;--sho-lamp-halo:0.0794;--sho-border-glow:0.3985}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"28\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1832;--sho-lamp-halo:0.0816;--sho-border-glow:0.4040}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"29\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1888;--sho-lamp-halo:0.0838;--sho-border-glow:0.4095}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"30\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.1945;--sho-lamp-halo:0.0860;--sho-border-glow:0.4150}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"31\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2001;--sho-lamp-halo:0.0882;--sho-border-glow:0.4205}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"32\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2058;--sho-lamp-halo:0.0904;--sho-border-glow:0.4260}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"33\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2114;--sho-lamp-halo:0.0926;--sho-border-glow:0.4315}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"34\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2171;--sho-lamp-halo:0.0948;--sho-border-glow:0.4370}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"35\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2227;--sho-lamp-halo:0.0970;--sho-border-glow:0.4425}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"36\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2284;--sho-lamp-halo:0.0992;--sho-border-glow:0.4480}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"37\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2340;--sho-lamp-halo:0.1014;--sho-border-glow:0.4535}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"38\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2397;--sho-lamp-halo:0.1036;--sho-border-glow:0.4590}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"39\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2453;--sho-lamp-halo:0.1058;--sho-border-glow:0.4645}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"40\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2510;--sho-lamp-halo:0.1080;--sho-border-glow:0.4700}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"41\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2566;--sho-lamp-halo:0.1102;--sho-border-glow:0.4755}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"42\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2623;--sho-lamp-halo:0.1124;--sho-border-glow:0.4810}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"43\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2679;--sho-lamp-halo:0.1146;--sho-border-glow:0.4865}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"44\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2736;--sho-lamp-halo:0.1168;--sho-border-glow:0.4920}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"45\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2792;--sho-lamp-halo:0.1190;--sho-border-glow:0.4975}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"46\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2849;--sho-lamp-halo:0.1212;--sho-border-glow:0.5030}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"47\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2905;--sho-lamp-halo:0.1234;--sho-border-glow:0.5085}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"48\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.2962;--sho-lamp-halo:0.1256;--sho-border-glow:0.5140}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"49\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3019;--sho-lamp-halo:0.1278;--sho-border-glow:0.5195}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"50\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3075;--sho-lamp-halo:0.1300;--sho-border-glow:0.5250}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"51\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3131;--sho-lamp-halo:0.1322;--sho-border-glow:0.5305}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"52\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3188;--sho-lamp-halo:0.1344;--sho-border-glow:0.5360}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"53\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3245;--sho-lamp-halo:0.1366;--sho-border-glow:0.5415}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"54\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3301;--sho-lamp-halo:0.1388;--sho-border-glow:0.5470}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"55\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3357;--sho-lamp-halo:0.1410;--sho-border-glow:0.5525}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"56\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3414;--sho-lamp-halo:0.1432;--sho-border-glow:0.5580}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"57\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3470;--sho-lamp-halo:0.1454;--sho-border-glow:0.5635}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"58\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3527;--sho-lamp-halo:0.1476;--sho-border-glow:0.5690}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"59\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3583;--sho-lamp-halo:0.1498;--sho-border-glow:0.5745}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"60\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3640;--sho-lamp-halo:0.1520;--sho-border-glow:0.5800}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"61\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3696;--sho-lamp-halo:0.1542;--sho-border-glow:0.5855}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"62\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3753;--sho-lamp-halo:0.1564;--sho-border-glow:0.5910}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"63\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3810;--sho-lamp-halo:0.1586;--sho-border-glow:0.5965}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"64\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3866;--sho-lamp-halo:0.1608;--sho-border-glow:0.6020}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"65\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3922;--sho-lamp-halo:0.1630;--sho-border-glow:0.6075}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"66\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.3979;--sho-lamp-halo:0.1652;--sho-border-glow:0.6130}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"67\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4036;--sho-lamp-halo:0.1674;--sho-border-glow:0.6185}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"68\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4092;--sho-lamp-halo:0.1696;--sho-border-glow:0.6240}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"69\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4148;--sho-lamp-halo:0.1718;--sho-border-glow:0.6295}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"70\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4205;--sho-lamp-halo:0.1740;--sho-border-glow:0.6350}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"71\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4261;--sho-lamp-halo:0.1762;--sho-border-glow:0.6405}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"72\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4318;--sho-lamp-halo:0.1784;--sho-border-glow:0.6460}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"73\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4374;--sho-lamp-halo:0.1806;--sho-border-glow:0.6515}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"74\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4431;--sho-lamp-halo:0.1828;--sho-border-glow:0.6570}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"75\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4487;--sho-lamp-halo:0.1850;--sho-border-glow:0.6625}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"76\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4544;--sho-lamp-halo:0.1872;--sho-border-glow:0.6680}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"77\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4601;--sho-lamp-halo:0.1894;--sho-border-glow:0.6735}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"78\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4657;--sho-lamp-halo:0.1916;--sho-border-glow:0.6790}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"79\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4713;--sho-lamp-halo:0.1938;--sho-border-glow:0.6845}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"80\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4770;--sho-lamp-halo:0.1960;--sho-border-glow:0.6900}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"81\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4827;--sho-lamp-halo:0.1982;--sho-border-glow:0.6955}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"82\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4883;--sho-lamp-halo:0.2004;--sho-border-glow:0.7010}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"83\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4939;--sho-lamp-halo:0.2026;--sho-border-glow:0.7065}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"84\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.4996;--sho-lamp-halo:0.2048;--sho-border-glow:0.7120}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"85\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5052;--sho-lamp-halo:0.2070;--sho-border-glow:0.7175}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"86\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5109;--sho-lamp-halo:0.2092;--sho-border-glow:0.7230}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"87\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5165;--sho-lamp-halo:0.2114;--sho-border-glow:0.7285}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"88\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5222;--sho-lamp-halo:0.2136;--sho-border-glow:0.7340}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"89\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5278;--sho-lamp-halo:0.2158;--sho-border-glow:0.7395}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"90\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5335;--sho-lamp-halo:0.2180;--sho-border-glow:0.7450}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"91\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5392;--sho-lamp-halo:0.2202;--sho-border-glow:0.7505}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"92\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5448;--sho-lamp-halo:0.2224;--sho-border-glow:0.7560}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"93\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5504;--sho-lamp-halo:0.2246;--sho-border-glow:0.7615}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"94\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5561;--sho-lamp-halo:0.2268;--sho-border-glow:0.7670}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"95\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5617;--sho-lamp-halo:0.2290;--sho-border-glow:0.7725}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"96\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5674;--sho-lamp-halo:0.2312;--sho-border-glow:0.7780}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"97\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5730;--sho-lamp-halo:0.2334;--sho-border-glow:0.7835}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"98\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5787;--sho-lamp-halo:0.2356;--sho-border-glow:0.7890}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"99\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5843;--sho-lamp-halo:0.2378;--sho-border-glow:0.7945}\nhtml[data-sho-home=\"on\"] [data-sho-percent=\"100\"][data-sho-light=\"on\"]{--sho-lamp-glow:0.5900;--sho-lamp-halo:0.2400;--sho-border-glow:0.8000}\n\n/* Mobile pilot: preserve native controls; only recognized room grids are adjusted. */\n@media (max-width:599px){html[data-sho-home=\"on\"] [data-sho-room-grid=\"yes\"]{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}html[data-sho-home=\"on\"] [data-sho-room-item=\"yes\"]{min-width:0!important}html[data-sho-home=\"on\"] [data-sho-surface=\"card\"]{box-sizing:border-box!important;min-height:64px!important;max-width:100%!important}html[data-sho-home=\"on\"] [data-sho-surface=\"card\"] .content{min-width:0!important}}\n@media (min-width:600px) and (max-width:1100px){html[data-sho-home=\"on\"] [data-sho-room-grid=\"yes\"]{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important}}\n@media (max-width:340px){html[data-sho-home=\"on\"] [data-sho-room-grid=\"yes\"]{grid-template-columns:minmax(0,1fr)!important}}\n\n/* Compact tile layout: preserve room paging and native multi-control cards. */\n@media(max-width:1100px){\n  html[data-sho-home=\"on\"] [data-sho-room-grid=\"yes\"]{gap:var(--sho-ota-gap,6px)!important;align-items:start!important;align-content:start!important;grid-auto-rows:auto!important}\n  html[data-sho-home=\"on\"] [data-sho-room-item=\"yes\"]{align-self:start!important}  [data-sho-room-item=\"yes\"]:not([data-sho-surface=\"card\"]){background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0!important;min-height:0!important;height:auto!important;align-self:start!important}\n  html[data-sho-home=\"on\"] [data-sho-surface=\"card\"].on-off-tile:not(.slider-LIGHT):not(:has(button,input,select,textarea,a,[role=\"button\"],[role=\"slider\"],[role=\"switch\"],[aria-expanded],.slider,video,canvas,iframe)){\n    height:auto!important;min-height:var(--sho-ota-min-height,64px)!important;align-self:start!important;\n  }\n}\n");
/* Local presentation only. No fetch, storage, cookies, credentials or device commands. Native room disclosures only may be opened. */
(() => {
  'use strict';
  if (location.origin !== 'https://home.google.com') return;
  const html = document.documentElement;
  const rootStyle = `
    [data-sho-surface="shell"]{background:transparent!important}
    [data-sho-surface="header"]{background:linear-gradient(110deg,#1d2b37,#10232b)!important;border-bottom:1px solid #d5af6c45!important;box-shadow:inset 0 1px #ffffff0b,0 6px 20px #0003!important}
    [data-sho-surface="card"]{border-radius:20px!important;box-shadow:inset 0 0 0 1px #d5af6c58,inset 0 1px #ffffff10,0 5px 15px #0004!important}
    [data-sho-surface="card"][data-sho-neutral="yes"]{background:linear-gradient(132deg,#263846,#13232e 62%,#101e2b)!important;color:#eef4f5!important}
    [data-sho-surface="card"]:focus-visible{outline:2px solid #f1d59d!important;outline-offset:3px!important}
    [data-sho-surface="heading"]{color:#e9cb92!important;letter-spacing:.015em}

/* Light state is read from existing controls, never guessed from brightness alone. */
[data-sho-surface="card"][data-sho-light="off"] {
  background: linear-gradient(135deg,#151e2a,#0b1420 75%) !important;
  color:#b5c3cf !important;
  box-shadow:inset 0 0 0 1px #b49a6840,0 5px 15px #0005 !important;
}
[data-sho-surface="card"][data-sho-light="on"] {
  background: radial-gradient(ellipse at 86% 0%,rgba(255,215,145,var(--sho-lamp-glow,.25)),transparent 80%),linear-gradient(135deg,#4c402c,#253039 65%,#182631) !important;
  color:#fff5e0 !important;
  box-shadow:inset 0 0 0 1px #f4d18aa0,inset 0 1px #fff3,0 0 17px rgba(238,188,99,var(--sho-lamp-halo,.20)) !important;
}
[data-sho-surface="card"][data-sho-light="on"] [data-sho-dimmer="yes"] {accent-color:#f1ca83 !important;}
[data-sho-brightness="0"]{--sho-lamp-glow:0.100;--sho-lamp-halo:0.080}
[data-sho-brightness="1"]{--sho-lamp-glow:0.124;--sho-lamp-halo:0.093}
[data-sho-brightness="2"]{--sho-lamp-glow:0.149;--sho-lamp-halo:0.107}
[data-sho-brightness="3"]{--sho-lamp-glow:0.173;--sho-lamp-halo:0.120}
[data-sho-brightness="4"]{--sho-lamp-glow:0.198;--sho-lamp-halo:0.134}
[data-sho-brightness="5"]{--sho-lamp-glow:0.223;--sho-lamp-halo:0.148}
[data-sho-brightness="6"]{--sho-lamp-glow:0.247;--sho-lamp-halo:0.161}
[data-sho-brightness="7"]{--sho-lamp-glow:0.271;--sho-lamp-halo:0.174}
[data-sho-brightness="8"]{--sho-lamp-glow:0.296;--sho-lamp-halo:0.188}
[data-sho-brightness="9"]{--sho-lamp-glow:0.321;--sho-lamp-halo:0.202}
[data-sho-brightness="10"]{--sho-lamp-glow:0.345;--sho-lamp-halo:0.215}
[data-sho-brightness="11"]{--sho-lamp-glow:0.369;--sho-lamp-halo:0.229}
[data-sho-brightness="12"]{--sho-lamp-glow:0.394;--sho-lamp-halo:0.242}
[data-sho-brightness="13"]{--sho-lamp-glow:0.418;--sho-lamp-halo:0.256}
[data-sho-brightness="14"]{--sho-lamp-glow:0.443;--sho-lamp-halo:0.269}
[data-sho-brightness="15"]{--sho-lamp-glow:0.468;--sho-lamp-halo:0.283}
[data-sho-brightness="16"]{--sho-lamp-glow:0.492;--sho-lamp-halo:0.296}
[data-sho-brightness="17"]{--sho-lamp-glow:0.516;--sho-lamp-halo:0.309}
[data-sho-brightness="18"]{--sho-lamp-glow:0.541;--sho-lamp-halo:0.323}
[data-sho-brightness="19"]{--sho-lamp-glow:0.566;--sho-lamp-halo:0.337}
[data-sho-brightness="20"]{--sho-lamp-glow:0.590;--sho-lamp-halo:0.350}

/* Open Room Layout: existing sibling device nodes only; no clone, move or new device controls. */
[data-sho-room-grid="yes"]{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(142px,calc((100% - 60px)/6))),1fr))!important;gap:12px!important;align-items:start!important;min-width:0!important;width:100%!important;max-width:100%!important}
[data-sho-room-item="yes"]{min-width:0!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important;margin:0!important}
[data-sho-room-item="yes"] [data-sho-surface="card"]{min-width:0!important;max-width:100%!important;width:100%!important;box-sizing:border-box!important}
[data-sho-room-open="yes"]>summary{list-style:none!important;cursor:default!important;color:#e9cb92!important;letter-spacing:.025em}
[data-sho-room-open="yes"]>summary::-webkit-details-marker{display:none!important}
[data-sho-room-open="yes"]>summary::marker{content:""}
[data-sho-surface="card"][data-sho-light="on"]{border-color:rgba(244,209,138,.72)!important}
[data-sho-surface="card"][data-sho-light="off"]{border-color:rgba(180,154,104,.24)!important}
@media(prefers-reduced-motion:no-preference){[data-sho-surface="card"]{transition:background .18s ease,box-shadow .18s ease,border-color .18s ease}}

/* Exact native light brightness; visual only, never modify slider width or events. */
[data-sho-percent="0"]{--sho-lamp-glow:0.1000;--sho-lamp-halo:0.0800}
[data-sho-percent="1"]{--sho-lamp-glow:0.1049;--sho-lamp-halo:0.0827}
[data-sho-percent="2"]{--sho-lamp-glow:0.1098;--sho-lamp-halo:0.0854}
[data-sho-percent="3"]{--sho-lamp-glow:0.1147;--sho-lamp-halo:0.0881}
[data-sho-percent="4"]{--sho-lamp-glow:0.1196;--sho-lamp-halo:0.0908}
[data-sho-percent="5"]{--sho-lamp-glow:0.1245;--sho-lamp-halo:0.0935}
[data-sho-percent="6"]{--sho-lamp-glow:0.1294;--sho-lamp-halo:0.0962}
[data-sho-percent="7"]{--sho-lamp-glow:0.1343;--sho-lamp-halo:0.0989}
[data-sho-percent="8"]{--sho-lamp-glow:0.1392;--sho-lamp-halo:0.1016}
[data-sho-percent="9"]{--sho-lamp-glow:0.1441;--sho-lamp-halo:0.1043}
[data-sho-percent="10"]{--sho-lamp-glow:0.1490;--sho-lamp-halo:0.1070}
[data-sho-percent="11"]{--sho-lamp-glow:0.1539;--sho-lamp-halo:0.1097}
[data-sho-percent="12"]{--sho-lamp-glow:0.1588;--sho-lamp-halo:0.1124}
[data-sho-percent="13"]{--sho-lamp-glow:0.1637;--sho-lamp-halo:0.1151}
[data-sho-percent="14"]{--sho-lamp-glow:0.1686;--sho-lamp-halo:0.1178}
[data-sho-percent="15"]{--sho-lamp-glow:0.1735;--sho-lamp-halo:0.1205}
[data-sho-percent="16"]{--sho-lamp-glow:0.1784;--sho-lamp-halo:0.1232}
[data-sho-percent="17"]{--sho-lamp-glow:0.1833;--sho-lamp-halo:0.1259}
[data-sho-percent="18"]{--sho-lamp-glow:0.1882;--sho-lamp-halo:0.1286}
[data-sho-percent="19"]{--sho-lamp-glow:0.1931;--sho-lamp-halo:0.1313}
[data-sho-percent="20"]{--sho-lamp-glow:0.1980;--sho-lamp-halo:0.1340}
[data-sho-percent="21"]{--sho-lamp-glow:0.2029;--sho-lamp-halo:0.1367}
[data-sho-percent="22"]{--sho-lamp-glow:0.2078;--sho-lamp-halo:0.1394}
[data-sho-percent="23"]{--sho-lamp-glow:0.2127;--sho-lamp-halo:0.1421}
[data-sho-percent="24"]{--sho-lamp-glow:0.2176;--sho-lamp-halo:0.1448}
[data-sho-percent="25"]{--sho-lamp-glow:0.2225;--sho-lamp-halo:0.1475}
[data-sho-percent="26"]{--sho-lamp-glow:0.2274;--sho-lamp-halo:0.1502}
[data-sho-percent="27"]{--sho-lamp-glow:0.2323;--sho-lamp-halo:0.1529}
[data-sho-percent="28"]{--sho-lamp-glow:0.2372;--sho-lamp-halo:0.1556}
[data-sho-percent="29"]{--sho-lamp-glow:0.2421;--sho-lamp-halo:0.1583}
[data-sho-percent="30"]{--sho-lamp-glow:0.2470;--sho-lamp-halo:0.1610}
[data-sho-percent="31"]{--sho-lamp-glow:0.2519;--sho-lamp-halo:0.1637}
[data-sho-percent="32"]{--sho-lamp-glow:0.2568;--sho-lamp-halo:0.1664}
[data-sho-percent="33"]{--sho-lamp-glow:0.2617;--sho-lamp-halo:0.1691}
[data-sho-percent="34"]{--sho-lamp-glow:0.2666;--sho-lamp-halo:0.1718}
[data-sho-percent="35"]{--sho-lamp-glow:0.2715;--sho-lamp-halo:0.1745}
[data-sho-percent="36"]{--sho-lamp-glow:0.2764;--sho-lamp-halo:0.1772}
[data-sho-percent="37"]{--sho-lamp-glow:0.2813;--sho-lamp-halo:0.1799}
[data-sho-percent="38"]{--sho-lamp-glow:0.2862;--sho-lamp-halo:0.1826}
[data-sho-percent="39"]{--sho-lamp-glow:0.2911;--sho-lamp-halo:0.1853}
[data-sho-percent="40"]{--sho-lamp-glow:0.2960;--sho-lamp-halo:0.1880}
[data-sho-percent="41"]{--sho-lamp-glow:0.3009;--sho-lamp-halo:0.1907}
[data-sho-percent="42"]{--sho-lamp-glow:0.3058;--sho-lamp-halo:0.1934}
[data-sho-percent="43"]{--sho-lamp-glow:0.3107;--sho-lamp-halo:0.1961}
[data-sho-percent="44"]{--sho-lamp-glow:0.3156;--sho-lamp-halo:0.1988}
[data-sho-percent="45"]{--sho-lamp-glow:0.3205;--sho-lamp-halo:0.2015}
[data-sho-percent="46"]{--sho-lamp-glow:0.3254;--sho-lamp-halo:0.2042}
[data-sho-percent="47"]{--sho-lamp-glow:0.3303;--sho-lamp-halo:0.2069}
[data-sho-percent="48"]{--sho-lamp-glow:0.3352;--sho-lamp-halo:0.2096}
[data-sho-percent="49"]{--sho-lamp-glow:0.3401;--sho-lamp-halo:0.2123}
[data-sho-percent="50"]{--sho-lamp-glow:0.3450;--sho-lamp-halo:0.2150}
[data-sho-percent="51"]{--sho-lamp-glow:0.3499;--sho-lamp-halo:0.2177}
[data-sho-percent="52"]{--sho-lamp-glow:0.3548;--sho-lamp-halo:0.2204}
[data-sho-percent="53"]{--sho-lamp-glow:0.3597;--sho-lamp-halo:0.2231}
[data-sho-percent="54"]{--sho-lamp-glow:0.3646;--sho-lamp-halo:0.2258}
[data-sho-percent="55"]{--sho-lamp-glow:0.3695;--sho-lamp-halo:0.2285}
[data-sho-percent="56"]{--sho-lamp-glow:0.3744;--sho-lamp-halo:0.2312}
[data-sho-percent="57"]{--sho-lamp-glow:0.3793;--sho-lamp-halo:0.2339}
[data-sho-percent="58"]{--sho-lamp-glow:0.3842;--sho-lamp-halo:0.2366}
[data-sho-percent="59"]{--sho-lamp-glow:0.3891;--sho-lamp-halo:0.2393}
[data-sho-percent="60"]{--sho-lamp-glow:0.3940;--sho-lamp-halo:0.2420}
[data-sho-percent="61"]{--sho-lamp-glow:0.3989;--sho-lamp-halo:0.2447}
[data-sho-percent="62"]{--sho-lamp-glow:0.4038;--sho-lamp-halo:0.2474}
[data-sho-percent="63"]{--sho-lamp-glow:0.4087;--sho-lamp-halo:0.2501}
[data-sho-percent="64"]{--sho-lamp-glow:0.4136;--sho-lamp-halo:0.2528}
[data-sho-percent="65"]{--sho-lamp-glow:0.4185;--sho-lamp-halo:0.2555}
[data-sho-percent="66"]{--sho-lamp-glow:0.4234;--sho-lamp-halo:0.2582}
[data-sho-percent="67"]{--sho-lamp-glow:0.4283;--sho-lamp-halo:0.2609}
[data-sho-percent="68"]{--sho-lamp-glow:0.4332;--sho-lamp-halo:0.2636}
[data-sho-percent="69"]{--sho-lamp-glow:0.4381;--sho-lamp-halo:0.2663}
[data-sho-percent="70"]{--sho-lamp-glow:0.4430;--sho-lamp-halo:0.2690}
[data-sho-percent="71"]{--sho-lamp-glow:0.4479;--sho-lamp-halo:0.2717}
[data-sho-percent="72"]{--sho-lamp-glow:0.4528;--sho-lamp-halo:0.2744}
[data-sho-percent="73"]{--sho-lamp-glow:0.4577;--sho-lamp-halo:0.2771}
[data-sho-percent="74"]{--sho-lamp-glow:0.4626;--sho-lamp-halo:0.2798}
[data-sho-percent="75"]{--sho-lamp-glow:0.4675;--sho-lamp-halo:0.2825}
[data-sho-percent="76"]{--sho-lamp-glow:0.4724;--sho-lamp-halo:0.2852}
[data-sho-percent="77"]{--sho-lamp-glow:0.4773;--sho-lamp-halo:0.2879}
[data-sho-percent="78"]{--sho-lamp-glow:0.4822;--sho-lamp-halo:0.2906}
[data-sho-percent="79"]{--sho-lamp-glow:0.4871;--sho-lamp-halo:0.2933}
[data-sho-percent="80"]{--sho-lamp-glow:0.4920;--sho-lamp-halo:0.2960}
[data-sho-percent="81"]{--sho-lamp-glow:0.4969;--sho-lamp-halo:0.2987}
[data-sho-percent="82"]{--sho-lamp-glow:0.5018;--sho-lamp-halo:0.3014}
[data-sho-percent="83"]{--sho-lamp-glow:0.5067;--sho-lamp-halo:0.3041}
[data-sho-percent="84"]{--sho-lamp-glow:0.5116;--sho-lamp-halo:0.3068}
[data-sho-percent="85"]{--sho-lamp-glow:0.5165;--sho-lamp-halo:0.3095}
[data-sho-percent="86"]{--sho-lamp-glow:0.5214;--sho-lamp-halo:0.3122}
[data-sho-percent="87"]{--sho-lamp-glow:0.5263;--sho-lamp-halo:0.3149}
[data-sho-percent="88"]{--sho-lamp-glow:0.5312;--sho-lamp-halo:0.3176}
[data-sho-percent="89"]{--sho-lamp-glow:0.5361;--sho-lamp-halo:0.3203}
[data-sho-percent="90"]{--sho-lamp-glow:0.5410;--sho-lamp-halo:0.3230}
[data-sho-percent="91"]{--sho-lamp-glow:0.5459;--sho-lamp-halo:0.3257}
[data-sho-percent="92"]{--sho-lamp-glow:0.5508;--sho-lamp-halo:0.3284}
[data-sho-percent="93"]{--sho-lamp-glow:0.5557;--sho-lamp-halo:0.3311}
[data-sho-percent="94"]{--sho-lamp-glow:0.5606;--sho-lamp-halo:0.3338}
[data-sho-percent="95"]{--sho-lamp-glow:0.5655;--sho-lamp-halo:0.3365}
[data-sho-percent="96"]{--sho-lamp-glow:0.5704;--sho-lamp-halo:0.3392}
[data-sho-percent="97"]{--sho-lamp-glow:0.5753;--sho-lamp-halo:0.3419}
[data-sho-percent="98"]{--sho-lamp-glow:0.5802;--sho-lamp-halo:0.3446}
[data-sho-percent="99"]{--sho-lamp-glow:0.5851;--sho-lamp-halo:0.3473}
[data-sho-percent="100"]{--sho-lamp-glow:0.5900;--sho-lamp-halo:0.3500}
[data-sho-light="on"].slider-LIGHT > .slider[data-sho-dimmer="yes"]{background-color:rgba(225,183,105,.18)!important}

/* v0.5: Quiet Luxury polish. Native controls, dimensions and hit targets remain untouched. */
[data-sho-surface="header"] {background:linear-gradient(110deg,#202936,#131b25 72%,#2d2925)!important;border-bottom:1px solid #c7a36455!important;}
[data-sho-surface="card"] {border-radius:20px!important;box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-border,.60)),inset 0 1px #ffffff0e,0 6px 16px #0003!important;}
[data-sho-surface="card"][data-sho-neutral="yes"] {background:linear-gradient(145deg,#222b36,#121923)!important;}
[data-sho-surface="card"][data-sho-light="off"] {background:linear-gradient(145deg,#1b232e,#0e151f)!important;color:#bdc6cf!important;box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-off-border,.53)),0 5px 15px #0004!important;}
[data-sho-surface="card"][data-sho-light="on"] {background:radial-gradient(ellipse at 82% 0%,rgba(244,199,112,var(--sho-lamp-glow,.25)),transparent 86%),linear-gradient(145deg,#252c35,#131b25)!important;color:#fff4df!important;box-shadow:inset 0 0 0 1px rgba(238,199,128,max(var(--sho-ota-on-floor,.55),var(--sho-border-glow,.60))),inset 0 1px #fff2,0 0 18px rgba(238,188,99,var(--sho-lamp-halo,.13))!important;}
[data-sho-surface="card"][data-sho-light="on"].slider-LIGHT > .slider[data-sho-dimmer="yes"] {background-color:rgba(225,183,105,.09)!important;}
[data-sho-surface="card"][data-sho-light="on"] .content .title {color:#fff4df!important;}
[data-sho-surface="card"][data-sho-light="on"] .content .subtitle {color:#f2d394!important;}
[data-sho-surface="heading"] {color:#e9cb92!important;letter-spacing:.025em;}
[data-sho-surface="card"]:focus-visible {outline:2px solid #f1d59d!important;outline-offset:3px!important;}
[data-sho-percent="0"][data-sho-light="on"]{--sho-lamp-glow:0.0250;--sho-lamp-halo:0.0200;--sho-border-glow:0.2500}
[data-sho-percent="1"][data-sho-light="on"]{--sho-lamp-glow:0.0307;--sho-lamp-halo:0.0222;--sho-border-glow:0.2555}
[data-sho-percent="2"][data-sho-light="on"]{--sho-lamp-glow:0.0363;--sho-lamp-halo:0.0244;--sho-border-glow:0.2610}
[data-sho-percent="3"][data-sho-light="on"]{--sho-lamp-glow:0.0420;--sho-lamp-halo:0.0266;--sho-border-glow:0.2665}
[data-sho-percent="4"][data-sho-light="on"]{--sho-lamp-glow:0.0476;--sho-lamp-halo:0.0288;--sho-border-glow:0.2720}
[data-sho-percent="5"][data-sho-light="on"]{--sho-lamp-glow:0.0532;--sho-lamp-halo:0.0310;--sho-border-glow:0.2775}
[data-sho-percent="6"][data-sho-light="on"]{--sho-lamp-glow:0.0589;--sho-lamp-halo:0.0332;--sho-border-glow:0.2830}
[data-sho-percent="7"][data-sho-light="on"]{--sho-lamp-glow:0.0645;--sho-lamp-halo:0.0354;--sho-border-glow:0.2885}
[data-sho-percent="8"][data-sho-light="on"]{--sho-lamp-glow:0.0702;--sho-lamp-halo:0.0376;--sho-border-glow:0.2940}
[data-sho-percent="9"][data-sho-light="on"]{--sho-lamp-glow:0.0759;--sho-lamp-halo:0.0398;--sho-border-glow:0.2995}
[data-sho-percent="10"][data-sho-light="on"]{--sho-lamp-glow:0.0815;--sho-lamp-halo:0.0420;--sho-border-glow:0.3050}
[data-sho-percent="11"][data-sho-light="on"]{--sho-lamp-glow:0.0872;--sho-lamp-halo:0.0442;--sho-border-glow:0.3105}
[data-sho-percent="12"][data-sho-light="on"]{--sho-lamp-glow:0.0928;--sho-lamp-halo:0.0464;--sho-border-glow:0.3160}
[data-sho-percent="13"][data-sho-light="on"]{--sho-lamp-glow:0.0985;--sho-lamp-halo:0.0486;--sho-border-glow:0.3215}
[data-sho-percent="14"][data-sho-light="on"]{--sho-lamp-glow:0.1041;--sho-lamp-halo:0.0508;--sho-border-glow:0.3270}
[data-sho-percent="15"][data-sho-light="on"]{--sho-lamp-glow:0.1097;--sho-lamp-halo:0.0530;--sho-border-glow:0.3325}
[data-sho-percent="16"][data-sho-light="on"]{--sho-lamp-glow:0.1154;--sho-lamp-halo:0.0552;--sho-border-glow:0.3380}
[data-sho-percent="17"][data-sho-light="on"]{--sho-lamp-glow:0.1210;--sho-lamp-halo:0.0574;--sho-border-glow:0.3435}
[data-sho-percent="18"][data-sho-light="on"]{--sho-lamp-glow:0.1267;--sho-lamp-halo:0.0596;--sho-border-glow:0.3490}
[data-sho-percent="19"][data-sho-light="on"]{--sho-lamp-glow:0.1323;--sho-lamp-halo:0.0618;--sho-border-glow:0.3545}
[data-sho-percent="20"][data-sho-light="on"]{--sho-lamp-glow:0.1380;--sho-lamp-halo:0.0640;--sho-border-glow:0.3600}
[data-sho-percent="21"][data-sho-light="on"]{--sho-lamp-glow:0.1436;--sho-lamp-halo:0.0662;--sho-border-glow:0.3655}
[data-sho-percent="22"][data-sho-light="on"]{--sho-lamp-glow:0.1493;--sho-lamp-halo:0.0684;--sho-border-glow:0.3710}
[data-sho-percent="23"][data-sho-light="on"]{--sho-lamp-glow:0.1549;--sho-lamp-halo:0.0706;--sho-border-glow:0.3765}
[data-sho-percent="24"][data-sho-light="on"]{--sho-lamp-glow:0.1606;--sho-lamp-halo:0.0728;--sho-border-glow:0.3820}
[data-sho-percent="25"][data-sho-light="on"]{--sho-lamp-glow:0.1662;--sho-lamp-halo:0.0750;--sho-border-glow:0.3875}
[data-sho-percent="26"][data-sho-light="on"]{--sho-lamp-glow:0.1719;--sho-lamp-halo:0.0772;--sho-border-glow:0.3930}
[data-sho-percent="27"][data-sho-light="on"]{--sho-lamp-glow:0.1775;--sho-lamp-halo:0.0794;--sho-border-glow:0.3985}
[data-sho-percent="28"][data-sho-light="on"]{--sho-lamp-glow:0.1832;--sho-lamp-halo:0.0816;--sho-border-glow:0.4040}
[data-sho-percent="29"][data-sho-light="on"]{--sho-lamp-glow:0.1888;--sho-lamp-halo:0.0838;--sho-border-glow:0.4095}
[data-sho-percent="30"][data-sho-light="on"]{--sho-lamp-glow:0.1945;--sho-lamp-halo:0.0860;--sho-border-glow:0.4150}
[data-sho-percent="31"][data-sho-light="on"]{--sho-lamp-glow:0.2001;--sho-lamp-halo:0.0882;--sho-border-glow:0.4205}
[data-sho-percent="32"][data-sho-light="on"]{--sho-lamp-glow:0.2058;--sho-lamp-halo:0.0904;--sho-border-glow:0.4260}
[data-sho-percent="33"][data-sho-light="on"]{--sho-lamp-glow:0.2114;--sho-lamp-halo:0.0926;--sho-border-glow:0.4315}
[data-sho-percent="34"][data-sho-light="on"]{--sho-lamp-glow:0.2171;--sho-lamp-halo:0.0948;--sho-border-glow:0.4370}
[data-sho-percent="35"][data-sho-light="on"]{--sho-lamp-glow:0.2227;--sho-lamp-halo:0.0970;--sho-border-glow:0.4425}
[data-sho-percent="36"][data-sho-light="on"]{--sho-lamp-glow:0.2284;--sho-lamp-halo:0.0992;--sho-border-glow:0.4480}
[data-sho-percent="37"][data-sho-light="on"]{--sho-lamp-glow:0.2340;--sho-lamp-halo:0.1014;--sho-border-glow:0.4535}
[data-sho-percent="38"][data-sho-light="on"]{--sho-lamp-glow:0.2397;--sho-lamp-halo:0.1036;--sho-border-glow:0.4590}
[data-sho-percent="39"][data-sho-light="on"]{--sho-lamp-glow:0.2453;--sho-lamp-halo:0.1058;--sho-border-glow:0.4645}
[data-sho-percent="40"][data-sho-light="on"]{--sho-lamp-glow:0.2510;--sho-lamp-halo:0.1080;--sho-border-glow:0.4700}
[data-sho-percent="41"][data-sho-light="on"]{--sho-lamp-glow:0.2566;--sho-lamp-halo:0.1102;--sho-border-glow:0.4755}
[data-sho-percent="42"][data-sho-light="on"]{--sho-lamp-glow:0.2623;--sho-lamp-halo:0.1124;--sho-border-glow:0.4810}
[data-sho-percent="43"][data-sho-light="on"]{--sho-lamp-glow:0.2679;--sho-lamp-halo:0.1146;--sho-border-glow:0.4865}
[data-sho-percent="44"][data-sho-light="on"]{--sho-lamp-glow:0.2736;--sho-lamp-halo:0.1168;--sho-border-glow:0.4920}
[data-sho-percent="45"][data-sho-light="on"]{--sho-lamp-glow:0.2792;--sho-lamp-halo:0.1190;--sho-border-glow:0.4975}
[data-sho-percent="46"][data-sho-light="on"]{--sho-lamp-glow:0.2849;--sho-lamp-halo:0.1212;--sho-border-glow:0.5030}
[data-sho-percent="47"][data-sho-light="on"]{--sho-lamp-glow:0.2905;--sho-lamp-halo:0.1234;--sho-border-glow:0.5085}
[data-sho-percent="48"][data-sho-light="on"]{--sho-lamp-glow:0.2962;--sho-lamp-halo:0.1256;--sho-border-glow:0.5140}
[data-sho-percent="49"][data-sho-light="on"]{--sho-lamp-glow:0.3019;--sho-lamp-halo:0.1278;--sho-border-glow:0.5195}
[data-sho-percent="50"][data-sho-light="on"]{--sho-lamp-glow:0.3075;--sho-lamp-halo:0.1300;--sho-border-glow:0.5250}
[data-sho-percent="51"][data-sho-light="on"]{--sho-lamp-glow:0.3131;--sho-lamp-halo:0.1322;--sho-border-glow:0.5305}
[data-sho-percent="52"][data-sho-light="on"]{--sho-lamp-glow:0.3188;--sho-lamp-halo:0.1344;--sho-border-glow:0.5360}
[data-sho-percent="53"][data-sho-light="on"]{--sho-lamp-glow:0.3245;--sho-lamp-halo:0.1366;--sho-border-glow:0.5415}
[data-sho-percent="54"][data-sho-light="on"]{--sho-lamp-glow:0.3301;--sho-lamp-halo:0.1388;--sho-border-glow:0.5470}
[data-sho-percent="55"][data-sho-light="on"]{--sho-lamp-glow:0.3357;--sho-lamp-halo:0.1410;--sho-border-glow:0.5525}
[data-sho-percent="56"][data-sho-light="on"]{--sho-lamp-glow:0.3414;--sho-lamp-halo:0.1432;--sho-border-glow:0.5580}
[data-sho-percent="57"][data-sho-light="on"]{--sho-lamp-glow:0.3470;--sho-lamp-halo:0.1454;--sho-border-glow:0.5635}
[data-sho-percent="58"][data-sho-light="on"]{--sho-lamp-glow:0.3527;--sho-lamp-halo:0.1476;--sho-border-glow:0.5690}
[data-sho-percent="59"][data-sho-light="on"]{--sho-lamp-glow:0.3583;--sho-lamp-halo:0.1498;--sho-border-glow:0.5745}
[data-sho-percent="60"][data-sho-light="on"]{--sho-lamp-glow:0.3640;--sho-lamp-halo:0.1520;--sho-border-glow:0.5800}
[data-sho-percent="61"][data-sho-light="on"]{--sho-lamp-glow:0.3696;--sho-lamp-halo:0.1542;--sho-border-glow:0.5855}
[data-sho-percent="62"][data-sho-light="on"]{--sho-lamp-glow:0.3753;--sho-lamp-halo:0.1564;--sho-border-glow:0.5910}
[data-sho-percent="63"][data-sho-light="on"]{--sho-lamp-glow:0.3810;--sho-lamp-halo:0.1586;--sho-border-glow:0.5965}
[data-sho-percent="64"][data-sho-light="on"]{--sho-lamp-glow:0.3866;--sho-lamp-halo:0.1608;--sho-border-glow:0.6020}
[data-sho-percent="65"][data-sho-light="on"]{--sho-lamp-glow:0.3922;--sho-lamp-halo:0.1630;--sho-border-glow:0.6075}
[data-sho-percent="66"][data-sho-light="on"]{--sho-lamp-glow:0.3979;--sho-lamp-halo:0.1652;--sho-border-glow:0.6130}
[data-sho-percent="67"][data-sho-light="on"]{--sho-lamp-glow:0.4036;--sho-lamp-halo:0.1674;--sho-border-glow:0.6185}
[data-sho-percent="68"][data-sho-light="on"]{--sho-lamp-glow:0.4092;--sho-lamp-halo:0.1696;--sho-border-glow:0.6240}
[data-sho-percent="69"][data-sho-light="on"]{--sho-lamp-glow:0.4148;--sho-lamp-halo:0.1718;--sho-border-glow:0.6295}
[data-sho-percent="70"][data-sho-light="on"]{--sho-lamp-glow:0.4205;--sho-lamp-halo:0.1740;--sho-border-glow:0.6350}
[data-sho-percent="71"][data-sho-light="on"]{--sho-lamp-glow:0.4261;--sho-lamp-halo:0.1762;--sho-border-glow:0.6405}
[data-sho-percent="72"][data-sho-light="on"]{--sho-lamp-glow:0.4318;--sho-lamp-halo:0.1784;--sho-border-glow:0.6460}
[data-sho-percent="73"][data-sho-light="on"]{--sho-lamp-glow:0.4374;--sho-lamp-halo:0.1806;--sho-border-glow:0.6515}
[data-sho-percent="74"][data-sho-light="on"]{--sho-lamp-glow:0.4431;--sho-lamp-halo:0.1828;--sho-border-glow:0.6570}
[data-sho-percent="75"][data-sho-light="on"]{--sho-lamp-glow:0.4487;--sho-lamp-halo:0.1850;--sho-border-glow:0.6625}
[data-sho-percent="76"][data-sho-light="on"]{--sho-lamp-glow:0.4544;--sho-lamp-halo:0.1872;--sho-border-glow:0.6680}
[data-sho-percent="77"][data-sho-light="on"]{--sho-lamp-glow:0.4601;--sho-lamp-halo:0.1894;--sho-border-glow:0.6735}
[data-sho-percent="78"][data-sho-light="on"]{--sho-lamp-glow:0.4657;--sho-lamp-halo:0.1916;--sho-border-glow:0.6790}
[data-sho-percent="79"][data-sho-light="on"]{--sho-lamp-glow:0.4713;--sho-lamp-halo:0.1938;--sho-border-glow:0.6845}
[data-sho-percent="80"][data-sho-light="on"]{--sho-lamp-glow:0.4770;--sho-lamp-halo:0.1960;--sho-border-glow:0.6900}
[data-sho-percent="81"][data-sho-light="on"]{--sho-lamp-glow:0.4827;--sho-lamp-halo:0.1982;--sho-border-glow:0.6955}
[data-sho-percent="82"][data-sho-light="on"]{--sho-lamp-glow:0.4883;--sho-lamp-halo:0.2004;--sho-border-glow:0.7010}
[data-sho-percent="83"][data-sho-light="on"]{--sho-lamp-glow:0.4939;--sho-lamp-halo:0.2026;--sho-border-glow:0.7065}
[data-sho-percent="84"][data-sho-light="on"]{--sho-lamp-glow:0.4996;--sho-lamp-halo:0.2048;--sho-border-glow:0.7120}
[data-sho-percent="85"][data-sho-light="on"]{--sho-lamp-glow:0.5052;--sho-lamp-halo:0.2070;--sho-border-glow:0.7175}
[data-sho-percent="86"][data-sho-light="on"]{--sho-lamp-glow:0.5109;--sho-lamp-halo:0.2092;--sho-border-glow:0.7230}
[data-sho-percent="87"][data-sho-light="on"]{--sho-lamp-glow:0.5165;--sho-lamp-halo:0.2114;--sho-border-glow:0.7285}
[data-sho-percent="88"][data-sho-light="on"]{--sho-lamp-glow:0.5222;--sho-lamp-halo:0.2136;--sho-border-glow:0.7340}
[data-sho-percent="89"][data-sho-light="on"]{--sho-lamp-glow:0.5278;--sho-lamp-halo:0.2158;--sho-border-glow:0.7395}
[data-sho-percent="90"][data-sho-light="on"]{--sho-lamp-glow:0.5335;--sho-lamp-halo:0.2180;--sho-border-glow:0.7450}
[data-sho-percent="91"][data-sho-light="on"]{--sho-lamp-glow:0.5392;--sho-lamp-halo:0.2202;--sho-border-glow:0.7505}
[data-sho-percent="92"][data-sho-light="on"]{--sho-lamp-glow:0.5448;--sho-lamp-halo:0.2224;--sho-border-glow:0.7560}
[data-sho-percent="93"][data-sho-light="on"]{--sho-lamp-glow:0.5504;--sho-lamp-halo:0.2246;--sho-border-glow:0.7615}
[data-sho-percent="94"][data-sho-light="on"]{--sho-lamp-glow:0.5561;--sho-lamp-halo:0.2268;--sho-border-glow:0.7670}
[data-sho-percent="95"][data-sho-light="on"]{--sho-lamp-glow:0.5617;--sho-lamp-halo:0.2290;--sho-border-glow:0.7725}
[data-sho-percent="96"][data-sho-light="on"]{--sho-lamp-glow:0.5674;--sho-lamp-halo:0.2312;--sho-border-glow:0.7780}
[data-sho-percent="97"][data-sho-light="on"]{--sho-lamp-glow:0.5730;--sho-lamp-halo:0.2334;--sho-border-glow:0.7835}
[data-sho-percent="98"][data-sho-light="on"]{--sho-lamp-glow:0.5787;--sho-lamp-halo:0.2356;--sho-border-glow:0.7890}
[data-sho-percent="99"][data-sho-light="on"]{--sho-lamp-glow:0.5843;--sho-lamp-halo:0.2378;--sho-border-glow:0.7945}
[data-sho-percent="100"][data-sho-light="on"]{--sho-lamp-glow:0.5900;--sho-lamp-halo:0.2400;--sho-border-glow:0.8000}

/* Compact tile layout: preserve room paging and native multi-control cards. */
@media(max-width:1100px){
  [data-sho-room-grid="yes"]{gap:var(--sho-ota-gap,6px)!important;align-items:start!important;align-content:start!important;grid-auto-rows:auto!important}
  [data-sho-room-item="yes"]{align-self:start!important}
  [data-sho-room-item="yes"]:not([data-sho-surface="card"]){background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0!important;min-height:0!important;height:auto!important;align-self:start!important}
  [data-sho-surface="card"].on-off-tile:not(.slider-LIGHT):not(:has(button,input,select,textarea,a,[role="button"],[role="slider"],[role="switch"],[aria-expanded],.slider,video,canvas,iframe)){
    height:auto!important;min-height:var(--sho-ota-min-height,64px)!important;align-self:start!important;
  }
}
/* SHO Golden Tile finish: clean single-card wrappers, warm gold trim, champagne ON state. */
html[data-sho-home="on"] [data-sho-surface="card"]{
  border-radius:18px!important;
  box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-border,.72)),0 5px 14px #0005!important;
}
html[data-sho-home="on"] [data-sho-surface="card"][data-sho-neutral="yes"]{
  background:linear-gradient(145deg,#293643,#131e2a 72%,#101923)!important;
  color:#f0e5d1!important;
}
html[data-sho-home="on"] [data-sho-surface="card"][data-sho-light="off"]{
  background:linear-gradient(145deg,#202d3a,#101a26 76%)!important;
  color:#c7d0d8!important;
  box-shadow:inset 0 0 0 1px rgba(207,176,121,var(--sho-ota-off-border,.48)),0 5px 14px #0005!important;
}
html[data-sho-home="on"] [data-sho-surface="card"][data-sho-light="on"]{
  background:radial-gradient(ellipse at 84% 0%,rgba(255,215,145,calc(var(--sho-lamp-glow,.25)*.55)),transparent 82%),linear-gradient(135deg,#55452f,#27333d 62%,#172532)!important;
  color:#fff4df!important;
  box-shadow:inset 0 0 0 1px rgba(246,216,159,max(var(--sho-ota-on-floor,.72),var(--sho-border-glow,.62))),inset 0 1px #fff3,0 0 16px rgba(231,184,100,calc(var(--sho-lamp-halo,.16)*.65))!important;
}
@media(max-width:1100px){
  html[data-sho-home="on"] [data-sho-room-wrap="yes"]:not([data-sho-surface="card"]){
    background:transparent!important;background-color:transparent!important;
    border-color:transparent!important;box-shadow:none!important;outline:0!important;
    min-height:0!important;height:auto!important;padding:0!important;
  }
}


/* SHO Golden Tiles v1.4.0 — unscoped selectors also work inside Google's shadow roots. */
[data-sho-surface="card"]{
  border-radius:18px!important;
  box-shadow:inset 0 0 0 1px rgba(207,176,121,.70),inset 0 1px #ffffff18,0 5px 14px #0005!important;
}
[data-sho-surface="card"][data-sho-neutral="yes"]{
  background:linear-gradient(145deg,#2b3946,#162431 70%,#101b25)!important;
  color:#f0e5d1!important;
}
[data-sho-surface="card"][data-sho-light="off"]{
  background:linear-gradient(145deg,#202f3d,#101b28 78%)!important;
  color:#d5dfe6!important;
  box-shadow:inset 0 0 0 1px rgba(207,176,121,.58),inset 0 1px #ffffff12,0 5px 14px #0005!important;
}
[data-sho-surface="card"][data-sho-light="on"]{
  background:radial-gradient(ellipse at 84% 0%,rgba(255,215,145,calc(var(--sho-lamp-glow,.25)*.62)),transparent 82%),linear-gradient(135deg,#59482f,#2b3740 62%,#172532)!important;
  color:#fff4df!important;
  box-shadow:inset 0 0 0 1px rgba(246,216,159,.82),inset 0 1px #fff4,0 0 16px rgba(231,184,100,calc(var(--sho-lamp-halo,.16)*.72))!important;
}
[data-sho-room-item="yes"]:not([data-sho-surface="card"]),
[data-sho-room-wrap="yes"]:not([data-sho-surface="card"]){
  background:transparent!important;background-image:none!important;background-color:transparent!important;
  border:0!important;border-radius:0!important;box-shadow:none!important;outline:0!important;
  min-height:0!important;height:auto!important;padding:0!important;margin:0!important;
  overflow:visible!important;
}
[data-sho-room-item="yes"]{position:relative!important;align-self:stretch!important;min-width:0!important;}
@media (min-width:350px) and (max-width:599px){
  [data-sho-room-grid="yes"]{column-gap:6px!important;row-gap:6px!important}
  [data-sho-room-item="yes"]:nth-child(2n+1):not(:last-child)::after{
    content:"";position:absolute;pointer-events:none;z-index:3;right:-3px;top:10px;bottom:10px;width:1px;
    background:linear-gradient(180deg,transparent,rgba(218,184,122,.66) 18%,rgba(218,184,122,.66) 82%,transparent);
  }
  [data-sho-room-item="yes"]:nth-child(n+3)::before{
    content:"";position:absolute;pointer-events:none;z-index:3;left:10px;right:10px;top:-3px;height:1px;
    background:linear-gradient(90deg,transparent,rgba(218,184,122,.42) 16%,rgba(218,184,122,.42) 84%,transparent);
  }
}
@media (min-width:600px) and (max-width:1100px){
  [data-sho-room-grid="yes"]{column-gap:8px!important;row-gap:8px!important}
  [data-sho-room-item="yes"]:nth-child(3n+1):not(:last-child)::after,
  [data-sho-room-item="yes"]:nth-child(3n+2):not(:last-child)::after{
    content:"";position:absolute;pointer-events:none;z-index:3;right:-4px;top:10px;bottom:10px;width:1px;
    background:linear-gradient(180deg,transparent,rgba(218,184,122,.60) 18%,rgba(218,184,122,.60) 82%,transparent);
  }
  [data-sho-room-item="yes"]:nth-child(n+4)::before{
    content:"";position:absolute;pointer-events:none;z-index:3;left:10px;right:10px;top:-4px;height:1px;
    background:linear-gradient(90deg,transparent,rgba(218,184,122,.38) 16%,rgba(218,184,122,.38) 84%,transparent);
  }
}
  `;
  // Apply the Golden finish to light-DOM tiles as well as Shadow DOM tiles.
  const goldenFinishStart = rootStyle.indexOf('/* SHO Golden Tile finish:');
  if (goldenFinishStart >= 0) GM_addStyle(rootStyle.slice(goldenFinishStart));
  const observed = new WeakSet();
  const sheets = new WeakSet();
  const tagged = new Set();
  let pending = false;
  const color = s => { const m = s.match(/rgba?\(\s*(\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)/); return m ? [+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]] : null; };
  function neutral(s){const c=color(s);return c&&c[3]>.65&&Math.max(...c.slice(0,3))-Math.min(...c.slice(0,3))<18&&Math.max(...c.slice(0,3))<100;}
  function tag(e,kind,n=false){e.dataset.shoSurface=kind;if(n)e.dataset.shoNeutral='yes';tagged.add(e);}
  function observe(root){if(observed.has(root))return;observed.add(root);observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','aria-pressed','aria-checked','aria-expanded','aria-selected','aria-valuenow','aria-valuemin','aria-valuemax','aria-valuetext','aria-label','value','checked','role','open'],characterData:true});}
  function styleShadow(root){if(sheets.has(root))return;try{const sheet=new CSSStyleSheet();sheet.replaceSync(rootStyle);root.adoptedStyleSheets=[...root.adoptedStyleSheets,sheet];sheets.add(root);}catch(_){/* leave unsupported roots untouched */}}
  function skip(e){return /^(SCRIPT|STYLE|LINK|META|SVG|PATH|IMG|VIDEO|CANVAS|IFRAME|INPUT|SELECT|TEXTAREA|OPTION)$/.test(e.tagName)||e.matches('[role="switch"],[role="slider"],[role="checkbox"],[role="menuitem"],[role="tab"], [contenteditable="true"]')||e.closest('[role="dialog"],[role="menu"],dialog,[contenteditable="true"]');}
  const lightWord = /\b(?:lights?|lighting|lamps?|bulbs?|l[aá]mp[aá]k?|vil[aá]g[ií]t[aá]s|f[eé]nyek?|izz[oó]|luminaires?|leuchten?)\b/i;
  const dimWord = /brightness|dimm?(?:er|ing)?|f[eé]nyer[őö]|helligkeit|luminosit/i;
  const otherRange = /temperature|colour|color|hue|saturation|volume|speed|h[őö]m[eé]rs[eé]klet|hanger[őö]/i;
  function deep(e,selector){
    const out=[]; const roots=[e];
    for(let i=0;i<roots.length;i++){
      const r=roots[i]; if(r.shadowRoot)roots.push(r.shadowRoot);
      if(r.matches?.(selector))out.push(r);
      for(const x of r.querySelectorAll('*')){if(x.matches(selector))out.push(x);if(x.shadowRoot)roots.push(x.shadowRoot);}
    }return [...new Set(out)];
  }
  function composedContains(parent,node){for(let n=node;n;n=n.parentElement||n.getRootNode()?.host){if(n===parent)return true;}return false;}
  function lightLabel(e){const parts=[e.innerText,e.getAttribute('aria-label'),e.getAttribute('title'),e.localName];for(const x of deep(e,'*')){for(const n of x.childNodes)if(n.nodeType===Node.TEXT_NODE)parts.push(n.textContent);parts.push(x.getAttribute('aria-label'),x.getAttribute('title'));}return parts.filter(Boolean).join(' ');}
  function isLight(e){return e.matches('.slider-LIGHT')||lightWord.test(lightLabel(e));}
  function stateOf(e){
    // Exact Google Home DOM from the 2 December DevTools audit.
    if(e.matches('.on-off-tile,.slider-LIGHT')){
      const subtitle=(e.querySelector('.content .subtitle')?.textContent||'').trim();
      if(e.matches('.readonly,[disabled],[aria-disabled="true"],[aria-busy="true"]')||/loading|offline|unavailable|not responding|betöltés|nem elérhető|nincs kapcsolat/i.test(subtitle))return 'unknown';
      const on=e.classList.contains('active'),off=e.classList.contains('inactive');
      if(on!==off)return on?'on':'off';
    }
    if(/(?:^|\n)\s*(?:loading|offline|unavailable|not responding|betöltés|nem elérhető|nincs kapcsolat)\s*(?:\n|$)/i.test(e.innerText||''))return 'unknown';
    const vals=new Set();
    for(const x of deep(e,'[role="switch"],[role="checkbox"],input[type="checkbox"],[aria-pressed]')){
      const label=(x.getAttribute('aria-label')||'')+' '+(x.getAttribute('title')||'');
      if(x.hasAttribute('aria-pressed')&&!/power|on.off|turn (?:on|off)|switch|kapcsol|\blight\b|\blamp\b/i.test(label)&&x!==e)continue;
      if(/favorite|favourite|mute|kedvenc|némít/i.test(label))continue;
      const v=x.getAttribute('aria-checked')??x.getAttribute('aria-pressed')??(x.matches('input[type="checkbox"]')?String(x.checked):null);
      if(v==='true'||v==='false')vals.add(v==='true'?'on':'off');
    }
    if(vals.size===1)return [...vals][0];if(vals.size>1)return 'unknown';
    const text=(e.innerText||'').split(/\n/).map(x=>x.trim().toLowerCase());
    const states=text.filter(x=>/^(on|off|be|ki|bekapcsolva|kikapcsolva|turned on|turned off)$/.test(x)).map(x=>/^(on|be|bekapcsolva|turned on)$/.test(x)?'on':'off');
    if(new Set(states).size===1)return states[0];
    return 'unknown';
  }
  function brightnessOf(e){
    // Google renders a direct slider child with its actual width as a percent.
    if(e.matches('.slider-LIGHT')){
      const sliders=Array.from(e.children).filter(x=>x.matches('.slider'));
      if(sliders.length===1){
        const x=sliders[0],raw=x.style.width.trim();
        if(/^\d+(?:\.\d+)?%$/.test(raw)){
          const n=parseFloat(raw);if(n>=0&&n<=100)return {element:x,pct:n/100};
        }
      }
    }
    const ranges=deep(e,'[role="slider"],input[type="range"]');
    const label=x=>[x.getAttribute('aria-label'),x.getAttribute('title'),x.getAttribute('name'),x.getAttribute('aria-valuetext')].filter(Boolean).join(' ');
    const named=ranges.filter(x=>dimWord.test(label(x))&&!otherRange.test(label(x)));
    const x=named.length===1?named[0]:!named.length&&ranges.length===1&&!otherRange.test(label(ranges[0]))?ranges[0]:null;
    if(!x)return null;
    const raw=x.getAttribute('aria-valuenow')??(x.matches('input[type="range"]')?x.value:null);
    const min=Number(x.getAttribute('aria-valuemin')??x.getAttribute('min')??0),max=Number(x.getAttribute('aria-valuemax')??x.getAttribute('max')??100);
    if(raw===null||raw===''||!Number.isFinite(Number(raw))||!Number.isFinite(min)||!Number.isFinite(max)||max<=min)return null;
    return {element:x,pct:Math.max(0,Math.min(1,(Number(raw)-min)/(max-min)))};
  }
  function decorateLight(e){
    const state=stateOf(e);if(state==='unknown')return;
    e.dataset.shoLight=state;delete e.dataset.shoNeutral;
    const b=brightnessOf(e);if(!b)return;
    b.element.dataset.shoDimmer='yes';tagged.add(b.element);
    e.dataset.shoBrightness=String(Math.round(b.pct*20));
    e.dataset.shoPercent=String(Math.round(b.pct*100));
  }
  const roomOpened = new WeakSet();
  function deviceLike(e){
    if(!e || e.matches('summary,header,h1,h2,h3,h4,[role="heading"],[role="dialog"],[role="menu"]'))return false;
    if(e.matches('[data-sho-surface="card"]'))return true;
    return !!e.querySelector('[data-sho-surface="card"]') && e.querySelectorAll('[data-sho-surface="card"]').length===1;
  }
  function safeRoomDetails(e){
    if(e.localName!=='details'||skip(e)||e.matches('[data-sho-surface="card"]'))return false;
    const summary=Array.from(e.children).find(x=>x.localName==='summary');
    if(!summary||summary.querySelector('button,input,select,a,[role="switch"],[role="slider"],[aria-pressed]'))return false;
    // Prefer explicit room semantics or a real heading + multiple device items.
    const semantic=/room|helyis[eé]g|szoba/i.test([e.localName,e.getAttribute('class'),e.getAttribute('data-testid'),e.getAttribute('aria-label')].join(' '));
    const heading=summary.querySelector('h2,h3,h4,[role="heading"]');
    if(!semantic&&!heading)return false;
    const body=Array.from(e.children).filter(x=>x!==summary);
    // The test requires distinct device/tile elements; a single lamp's dimmer is not a room.
    const devices=body.flatMap(x=>[x,...x.querySelectorAll('[role="listitem"],[data-device-id],button,[role="button"],*')]).filter(x=>{
      if(x.matches('summary,details,input,[role="switch"],[role="slider"]'))return false;
      if(x.matches('[role="listitem"],[data-device-id],.on-off-tile,.slider-LIGHT'))return true;
      return /(?:^|[-_\s])(?:device[-_]?tile|device[-_]?card|device[-_]?item)(?:$|[-_\s])/i.test(x.localName+' '+String(x.className));
    });
    const top=devices.filter(x=>!devices.some(y=>y!==x&&y.contains(x)));
    return top.length>=2 && top.every(x=>!x.matches('summary,details'));
  }
  function openNativeRooms(all){
    for(const e of all){
      if(!safeRoomDetails(e))continue;
      e.dataset.shoRoomOpen='yes';tagged.add(e);
      if(!e.open)e.open=true;
      if(!roomOpened.has(e)){
        roomOpened.add(e);
        // Native disclosure only; no click, no Google control event.
        e.addEventListener('toggle',()=>{if(e.dataset.shoRoomOpen==='yes'&&!e.open)e.open=true;});
        const summary=Array.from(e.children).find(x=>x.localName==='summary');
        summary?.addEventListener('click',ev=>{if(e.dataset.shoRoomOpen==='yes')ev.preventDefault();});
        summary?.addEventListener('keydown',ev=>{if(e.dataset.shoRoomOpen==='yes'&&['Enter',' '].includes(ev.key))ev.preventDefault();});
      }
    }
  }
  function markRoomGrids(selected){
    const parents=new Set();
    for(const tile of selected){
      let child=tile;
      for(let depth=0;depth<3&&child.parentElement;depth++){
        const parent=child.parentElement;
        if(parent===document.body||parent===html||parent.matches('button,a,[role="button"],[role="dialog"],[role="menu"],header,nav,summary')||skip(parent))break;
        parents.add(parent);
        if(!deviceLike(parent))break;
        child=parent;
      }
    }
    for(const parent of parents){
      const kids=Array.from(parent.children).filter(x=>x instanceof HTMLElement&&!x.matches('script,style,link,template')&&getComputedStyle(x).display!=='none');
      if(kids.length<2||!kids.every(deviceLike))continue;
      const distinct=kids.map(x=>x.matches('[data-sho-surface="card"]')?x:x.querySelector('[data-sho-surface="card"]'));
      if(new Set(distinct).size!==kids.length)continue;
      // Do not lay out a collection of unrelated sections, tabs or dialogs.
      if(kids.some(x=>x.querySelector('h1,h2,h3,h4,[role="heading"],video,canvas,iframe')))continue;
      parent.dataset.shoRoomGrid='yes';tagged.add(parent);
      for(const x of kids){x.dataset.shoRoomItem='yes';tagged.add(x);}
    }
  }
  function markCardWrappers(selected){
    // Mark only one-card presentation wrappers, never a room grid or a native control.
    for(const card of selected){
      let node=card.parentElement;
      for(let depth=0;node&&depth<4;depth++,node=node.parentElement){
        if(node===document.body||node===html||skip(node)||node.matches('button,a,[role="button"],details,summary,header,nav,[role="dialog"]'))break;
        const cards=node.querySelectorAll('[data-sho-surface="card"]');
        if(cards.length!==1||cards[0]!==card)break;
        node.dataset.shoRoomWrap='yes';tagged.add(node);
      }
    }
  }
  function scan(){
    pending=false;
    // Remove only our own markers before re-reading the original visual states.
    for(const e of tagged){delete e.dataset.shoSurface;delete e.dataset.shoNeutral;delete e.dataset.shoLight;delete e.dataset.shoDimmer;delete e.dataset.shoBrightness;delete e.dataset.shoPercent;delete e.dataset.shoRoomGrid;delete e.dataset.shoRoomItem;delete e.dataset.shoRoomOpen;delete e.dataset.shoRoomWrap;} tagged.clear();
    if(!/\/devices(?:\/|$)/.test(location.pathname)){delete html.dataset.shoHome;return;}
    html.dataset.shoHome='on';
    const roots=[document], all=[];
    for(let i=0;i<roots.length;i++){
      const root=roots[i];observe(root);if(root!==document)styleShadow(root);
      for(const e of root.querySelectorAll('*')){
        if(e.id==='sho-reverse-shell-dock')continue;
        if(e.shadowRoot)roots.push(e.shadowRoot);
        if(e instanceof HTMLElement)all.push(e);
      }
    }
    // Mobile pilot: leave all native disclosures unchanged.
    const candidates=[];
    const nativeTiles=all.filter(e=>e.matches('button.on-off-tile,button.slider-LIGHT,[role="button"].on-off-tile')&&!skip(e));
    const selected=[];
    for(const e of nativeTiles){
      const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
      tag(e,'card',true);selected.push(e);
      if(isLight(e))decorateLight(e);
    }
    for(const e of all){
      if(e===document.body||e===html||skip(e)||e.matches('details,summary,[data-sho-room-open="yes"]'))continue;
      const r=e.getBoundingClientRect();if(r.width<30||r.height<14||r.bottom<0||r.top>innerHeight+1200)continue;
      const s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none')continue;
      const role=e.getAttribute('role');const semantic=e.tagName.toLowerCase();
      if((semantic==='header'||role==='banner')&&r.width>innerWidth*.45&&r.height<220){tag(e,'header');continue;}
      if((semantic==='main'||role==='main')&&r.width>innerWidth*.4&&neutral(s.backgroundColor)){tag(e,'shell');continue;}
      if((/^h[1-4]$/.test(semantic)||role==='heading')&&r.height<100&&!nativeTiles.some(t=>composedContains(t,e))){tag(e,'heading');continue;}
      if(nativeTiles.some(t=>composedContains(e,t)||composedContains(t,e))||e.querySelector('h1,h2,h3,h4,[role="heading"]'))continue;
      const radius=parseFloat(s.borderTopLeftRadius)||0;
      if(r.width<120||r.height<58||r.height>420||radius<10||r.width/r.height<.8)continue;
      if(e.querySelector('video,canvas,iframe'))continue;
      const light=isLight(e);
      if(!light&&e.querySelector('[role="slider"],input[type="range"]'))continue;
      const bg=color(s.backgroundColor);if(!bg||bg[3]<.65||Math.max(...bg.slice(0,3))>235)continue;
      const label=(e.innerText||e.getAttribute('aria-label')||'').trim();
      if(label.length<2||label.length>160)continue;
      if(e.matches('button,[role="button"],[role="listitem"],a')||e.querySelector('button,[role="button"],svg,mat-icon,[aria-label]')||s.cursor==='pointer'||/device|tile|card/i.test(e.localName+' '+String(e.className)))candidates.push({e,r,s,light});
    }
    // Prefer the outer existing tile, not its nested switch, icon or button.
    for(const item of candidates){if(selected.some(p=>composedContains(p,item.e)))continue;selected.push(item.e);const active=item.e.matches('[aria-pressed="true"],[aria-checked="true"],[aria-selected="true"]')||!!item.e.querySelector('[aria-pressed="true"],[aria-checked="true"],[aria-selected="true"]');tag(item.e,'card',!active&&neutral(item.s.backgroundColor));if(item.light)decorateLight(item.e);}
    markRoomGrids(selected);
    markCardWrappers(selected);
  }
  function schedule(){if(!pending){pending=true;setTimeout(scan,120);}}
  const observer=new MutationObserver(schedule);
  observe(document);schedule();
  document.addEventListener('input',schedule,true);
  document.addEventListener('change',schedule,true);
  window.addEventListener('resize',schedule,{passive:true});
  window.addEventListener('pageshow',schedule,{passive:true});
  window.addEventListener('popstate',schedule,{passive:true});
  window.addEventListener('scroll',schedule,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
})();

}

// Reverse Shell v0.1.5, original baseline except unified version marker.
(() => {
  'use strict';
  if(location.origin!=='https://home.google.com')return;
  const SHO='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/';
  const ID='sho-reverse-shell-dock';
  const pageCss=`
    [data-sho-shell-title="yes"]{font-size:0!important;line-height:1.1!important;color:#f6e5bb!important}
    [data-sho-shell-title="yes"]::before{content:"SHO · HOUSEHOLD";display:block;font:800 10px/1.3 system-ui,sans-serif;letter-spacing:.16em;color:#d4ad72;margin-bottom:5px}
    [data-sho-shell-title="yes"]::after{content:"Okos otthon";display:block;font:650 25px/1.15 system-ui,sans-serif;color:#f6e5bb}
    html[data-sho-home="on"] [data-sho-surface="header"]{background:linear-gradient(120deg,#25251f,#14202d 70%)!important;border-bottom:1px solid #c0a16c60!important}
    html[data-sho-home="on"] [data-sho-room-grid="yes"]{align-items:start!important;align-content:start!important}
    @media(min-width:350px) and (max-width:599px){html[data-sho-home="on"] [data-sho-room-grid="yes"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
  `;
  const dockCss=`
    :host{color-scheme:dark;font:14px/1.2 system-ui,sans-serif}
    *{box-sizing:border-box}
    nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;padding:1px 8px;background:linear-gradient(145deg,#22262e,#101824);border-top:1px solid #c3a36a;box-shadow:0 -4px 14px #0005;color:#f1d29a}
    a,button{display:flex;flex-direction:row;align-items:center;justify-content:center;gap:4px;min-height:34px;min-width:0;padding:0 2px;background:none;color:inherit;border:0;border-radius:7px;font:650 9px/1.05 system-ui,sans-serif;text-decoration:none;cursor:pointer;touch-action:manipulation;white-space:nowrap}
    svg{width:16px;height:16px;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
    a:active,button:active{background:#c9a66c20}
    button:focus-visible,a:focus-visible{outline:2px solid #f1d59d;outline-offset:-2px}
  `;
  let dock=null,observer=null,timer=0,reserve=null,heading=null;
  const styled=new WeakSet();
  function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
  function sheet(root,css){
    try{const s=new CSSStyleSheet();s.replaceSync(css);root.adoptedStyleSheets=[...root.adoptedStyleSheets,s]}
    catch(_){(root.head||root).append(el('style',css))}
  }
  function markSheet(root){if(!styled.has(root)){sheet(root,pageCss);styled.add(root)}}
  const icons={home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7',house:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7'};
  function item(tag,label,icon){
    const n=el(tag);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',icons[icon]);svg.append(p);n.append(svg,el('span',label));return n;
  }
  // Explicit Android return, limited to the two fixed first-party SHO URLs.
  // Firefox may request confirmation or use the HTTPS fallback.
  function returnHref(url){
    if(!/Android/i.test(navigator.userAgent))return url;
    return 'intent://'+url.slice('https://'.length)+'#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.sec.android.app.sbrowser;S.browser_fallback_url='+encodeURIComponent(url)+';end';
  }
  function safeBottomInset(){
    const probe=el('div');
    probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.append(probe);
    const value=parseFloat(getComputedStyle(probe).paddingBottom)||0;
    probe.remove();
    return Math.max(0,value);
  }
  function make(){
    const node=el('div');node.id=ID;node.setAttribute('data-sho-version','1.4.1');
    const safeBottom=safeBottomInset();node.dataset.shoSafeBottom=String(safeBottom);
    for(const [k,v] of Object.entries({all:'initial',position:'fixed',display:'block',bottom:safeBottom+'px',left:'0px',right:'0px','z-index':'2147483000','pointer-events':'auto','box-sizing':'border-box'}))node.style.setProperty(k,v,'important');
    const shadow=node.attachShadow({mode:'open'});sheet(shadow,dockCss);
    const nav=el('nav');nav.setAttribute('aria-label','SHO navigáció');
    const home=item('a','Főoldal','home');home.href=returnHref(SHO);
    const house=item('a','Háztartás','house');house.href=returnHref(SHO+'lifestyle/');
    const refresh=item('button','Frissítés','refresh');refresh.type='button';refresh.addEventListener('click',()=>location.reload());
    nav.append(home,house,refresh);shadow.append(nav);return node;
  }
  function visible(e){const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'}
  function parent(e){return e.parentElement||e.getRootNode()?.host||null}
  function restore(){
    if(!reserve)return;
    for(const [k,v,priority] of reserve.saved){if(v)reserve.node.style.setProperty(k,v,priority);else reserve.node.style.removeProperty(k)}
    reserve=null;
  }
  function scrollTarget(){
    const tile=document.querySelector('[data-sho-room-grid="yes"],button.on-off-tile,button.slider-LIGHT,[data-sho-surface="card"]');
    for(let n=tile&&parent(tile);n&&n!==document.body&&n!==document.documentElement;n=parent(n)){
      const s=getComputedStyle(n),r=n.getBoundingClientRect();
      if(/^(auto|scroll|overlay)$/.test(s.overflowY)&&r.height>160&&r.width>innerWidth*.45)return n;
    }
    return document.scrollingElement||document.documentElement;
  }
  function setReserve(){
    const target=scrollTarget();
    const root=target===document.scrollingElement||target===document.documentElement||target===document.body;
    const node=root?document.body:target;
    const d=dock.getBoundingClientRect(),h=Math.ceil(d.height);
    const safeBottom=Math.max(0,Number(dock.dataset.shoSafeBottom)||0);
    if(!h)return;
    if(reserve&&reserve.node!==node)restore();
    if(!reserve){
      const keys=['padding-bottom','scroll-padding-bottom','max-height','box-sizing'];
      reserve={node,saved:keys.map(k=>[k,node.style.getPropertyValue(k),node.style.getPropertyPriority(k)]),
        base:parseFloat(getComputedStyle(node).paddingBottom)||0};
    }
    const set=(k,v)=>{if(node.style.getPropertyValue(k)!==v||node.style.getPropertyPriority(k)!=='important')node.style.setProperty(k,v,'important')};
    set('scroll-padding-bottom',h+safeBottom+8+'px');
    if(root){set('padding-bottom',reserve.base+h+safeBottom+8+'px');return}
    const top=node.getBoundingClientRect().top;
    const available=Math.floor(d.top-top);
    if(available>140){
      set('box-sizing','border-box');set('max-height',available+'px');
      set('padding-bottom',reserve.base+8+'px');
    }else set('padding-bottom',reserve.base+h+8+'px');
  }
  function title(){
    if(heading&&heading.isConnected)return;
    heading=[...document.querySelectorAll('h1,h2,h3,[role="heading"],[data-sho-surface="heading"]')].find(e=>
      /^(devices|eszközök)$/i.test((e.textContent||'').trim())&&e.children.length===0&&visible(e))||null;
    if(heading){markSheet(heading.getRootNode());heading.setAttribute('data-sho-shell-title','yes')}
  }
  // Room pages are a presentation-only enhancement. Never hide, move, clone,
  // or activate native devices. Unknown room structures retain native scrolling.
  let roomState=null;
  function roomBlocks(){
    const gridSelector='[data-sho-room-grid="yes"]';
    const titleSelector='h2,h3,h4,[role="heading"],[data-sho-surface="heading"]';
    const roots=[document];
    for(let i=0;i<roots.length&&i<32;i++){
      for(const e of roots[i].querySelectorAll('*'))if(e.shadowRoot&&e!==dock)roots.push(e.shadowRoot);
    }
    const groups=new Map();
    for(const root of roots){
      for(const grid of root.querySelectorAll(gridSelector)){
        if(!visible(grid)||grid.querySelector(gridSelector))continue;
        for(let p=grid.parentElement,depth=0;p&&depth<5;p=p.parentElement,depth++){
          if(p===document.body||p===document.documentElement||p.matches('button,a,nav,header,[role="button"],[role="dialog"]'))break;
          if(p.querySelectorAll(gridSelector).length!==1)break;
          const labels=[...p.querySelectorAll(titleSelector)].filter(e=>!grid.contains(e)&&visible(e)&&
            !e.closest('button,a,[role="button"]')&&e.textContent.trim().length>0&&e.textContent.trim().length<80&&
            !/^(devices|eszközök|okos otthon)$/i.test(e.textContent.trim()));
          if(labels.length!==1)continue;
          const group=p.parentElement;if(!group||group===document.body||group===document.documentElement)break;
          if(!groups.has(group))groups.set(group,new Set());
          groups.get(group).add(p);break;
        }
      }
    }
    const options=[...groups.entries()].filter(([g,blocks])=>blocks.size>=2&&
      [...g.children].filter(e=>visible(e)&&e.querySelector(gridSelector)).every(e=>blocks.has(e)));
    options.sort((a,b)=>b[1].size-a[1].size);
    return options.length?[...options[0][1]]:[];
  }
  function clearRooms(){
    if(!roomState)return;
    for(const [n,k,value,priority] of roomState.saved){
      if(value)n.style.setProperty(k,value,priority);else n.style.removeProperty(k);
    }
    roomState=null;
  }
  function roomPages(){
    if(!/Android/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>0&&innerWidth<=1200)){clearRooms();return}
    const blocks=roomBlocks();
    if(blocks.length<2){clearRooms();return}
    let scroller=null;
    for(let n=parent(blocks[0]);n&&n!==document.body&&n!==document.documentElement;n=parent(n)){
      const style=getComputedStyle(n),r=n.getBoundingClientRect();
      if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&r.height>180&&blocks.every(b=>n.contains(b))){scroller=n;break}
    }
    scroller=scroller||document.scrollingElement||document.documentElement;
    const rect=scroller.getBoundingClientRect();
    const top=scroller===document.scrollingElement?Math.max(0,blocks[0].getBoundingClientRect().top+(window.scrollY||0)):Math.max(0,rect.top);
    const available=Math.floor(dock.getBoundingClientRect().top-top-10);
    if(available<220){clearRooms();return}
    if(roomState&&roomState.scroller===scroller&&roomState.blocks.length===blocks.length&&
      roomState.blocks.every((n,i)=>n===blocks[i])&&roomState.available===available)return;
    clearRooms();roomState={scroller,blocks,available,saved:[]};
    function apply(n,k,v){roomState.saved.push([n,k,n.style.getPropertyValue(k),n.style.getPropertyPriority(k)]);n.style.setProperty(k,v,'important')}
    apply(scroller,'scroll-snap-type','y proximity');
    apply(scroller,'scroll-padding-top','8px');
    for(const block of blocks){
      apply(block,'min-height',available+'px');
      apply(block,'box-sizing','border-box');
      apply(block,'scroll-snap-align','start');
      apply(block,'scroll-snap-stop','normal');
    }
  }
  function reconcile(){
    timer=0;if(!document.body)return;
    if(!/\/devices(?:\/|$)/.test(location.pathname)){
      clearRooms();restore();dock?.remove();heading?.removeAttribute('data-sho-shell-title');heading=null;return;
    }
    if(!dock)dock=make();
    if(dock.parentNode!==document.body)document.body.append(dock);
    markSheet(document);title();
    // Do not cover dialogs, account menus or a native full-screen camera.
    const modal=document.fullscreenElement||[...document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')].find(visible);
    const display=modal?'none':'block';
    if(dock.style.getPropertyValue('display')!==display)dock.style.setProperty('display',display,'important');
    if(modal){clearRooms();restore();return}
    setReserve();roomPages();
  }
  function schedule(){if(!timer)timer=setTimeout(reconcile,180)}
  function start(){
    if(!document.body)return;
    reconcile();
    if(!observer){observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});}
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
  addEventListener('pageshow',start);addEventListener('popstate',schedule);addEventListener('resize',schedule,{passive:true});
  document.addEventListener('fullscreenchange',schedule);window.visualViewport?.addEventListener('resize',schedule,{passive:true});
})();


// SHO design configuration: fixed HTTPS endpoint; numeric allowlist only.
// No executable remote code, device commands, Google account data or request payload.
(() => {
  'use strict';
  if(location.origin!=='https://home.google.com')return;
  const URL='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/sh9/lifestyle/smart-home/theme-config.json';
  const ranges={gapPx:[4,16,'--sho-ota-gap','px'],simpleMinHeightPx:[56,100,'--sho-ota-min-height','px'],borderOpacity:[.15,.85,'--sho-ota-border',''],offBorderOpacity:[.15,.8,'--sho-ota-off-border',''],onBorderFloor:[.15,.8,'--sho-ota-on-floor','']};
  function valid(c){
    return c&&c.schema===1&&typeof c.revision==='string'&&/^\d{4}-\d{2}-\d{2}\.\d{1,4}$/.test(c.revision)&&Object.keys(c).length===7&&Object.entries(ranges).every(([k,[min,max]])=>typeof c[k]==='number'&&Number.isFinite(c[k])&&c[k]>=min&&c[k]<=max&&(!k.endsWith('Px')||Number.isInteger(c[k])));
  }
  let pending=false,last=0;
  function refresh(){
    if(!/\/devices(?:\/|$)/.test(location.pathname)||pending||Date.now()-last<15000||typeof GM_xmlhttpRequest!=='function')return;
    pending=true;last=Date.now();
    const done=()=>{pending=false};
    try{GM_xmlhttpRequest({method:'GET',url:URL,anonymous:true,redirect:'error',headers:{'Cache-Control':'no-cache'},timeout:6000,
      onload:r=>{done();try{
        if(r.status!==200||r.finalUrl!==URL||typeof r.responseText!=='string'||r.responseText.length>2048)return;
        const c=JSON.parse(r.responseText);if(!valid(c))return;
        const root=document.documentElement;
        for(const [k,[,,property,unit]] of Object.entries(ranges))root.style.setProperty(property,String(c[k])+unit);
        root.dataset.shoThemeRevision=c.revision;
      }catch(_){}},onerror:done,ontimeout:done,onabort:done});}catch(_){done()}
  }
  refresh();addEventListener('pageshow',refresh);addEventListener('popstate',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();
