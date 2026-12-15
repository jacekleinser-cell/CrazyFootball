import React, { useId } from 'react';
import { Team } from '../types';

interface TeamLogoProps {
  team: Pick<Team, 'id' | 'abbreviation' | 'colors' | 'city' | 'name'>;
  size?: number;
  className?: string;
}

const renderEmblemMarkup = (team: Pick<Team, 'id' | 'abbreviation' | 'colors'>, uid: string) => {
  const id = (team.id || '').toLowerCase();
  const c2 = team.colors.secondary || team.colors.accent || '#FFFFFF';

  switch (id) {
    case 'buf': // Buffalo — Detailed charging bison w/ horn, eye, beard, hooves & motion red streak
      return (
        <>
          <path
            d="M11 38 Q12 24 23 19 Q34 14 45 19 Q53 23 54 31 L50 39 L44 39 L45 48 L39 48 L37 39 L26 40 L24 48 L19 48 L19 39 L12 43 Z"
            fill="#FFFFFF"
            stroke="#001F54"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Shaggy shoulder & chest contour */}
          <path d="M27 20 Q23 28 24 38" fill="none" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
          {/* Curved horn & glowing eye */}
          <path d="M43 22 Q48 16 52 19 Q48 23 45 25 Z" fill="#E2E8F0" stroke="#001F54" strokeWidth="1.1" />
          <circle cx="45.5" cy="26.5" r="1.6" fill="#001F54" />
          {/* Signature scarlet charging stripe */}
          <path d="M12 29 L53.5 36.5 L51 39.5 L11 33 Z" fill="#C60C30" />
        </>
      );

    case 'mia': // Miami — Golden-orange sunburst halo + sleek leaping aqua dolphin w/ fins & tail fluke
      return (
        <>
          <defs>
            <linearGradient id={`mia-sun-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF7A00" />
              <stop offset="100%" stopColor="#FC4C02" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="20" fill="none" stroke={`url(#mia-sun-${uid})`} strokeWidth="4.2" />
          <path
            d="M32 9 L34 13 M48 16 L45 19 M55 32 L51 32 M48 48 L45 45 M32 55 L32 51 M16 48 L19 45 M9 32 L13 32 M16 16 L19 19"
            stroke="#FC4C02"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          {/* Leaping Dolphin body */}
          <path
            d="M15 41 Q22 20 40 20 Q47 20 51 25 Q46 27 42 29 Q35 37 23 44 L17 48 L19 43 Z"
            fill="#FFFFFF"
            stroke="#005778"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Dorsal fin & teal belly shading */}
          <path d="M29 22 L33 14 L36 21 Z" fill="#008E97" stroke="#005778" strokeWidth="1.1" />
          <path d="M21 39 Q32 30 44 25 Q36 33 24 41 Z" fill="#008E97" />
          <circle cx="44.5" cy="24.2" r="1.2" fill="#005778" />
        </>
      );

    case 'ne': // New England — Flying Elvis tricorne profile w/ metallic silver face & tricolor comet tail
      return (
        <>
          {/* Comet streaming ribbons */}
          <path d="M9 28 Q24 22 40 23 L35 28 L10 32 Z" fill="#002244" stroke="#B0B7BC" strokeWidth="1.2" />
          <path d="M10 34 L42 33 L39 38 L11 39 Z" fill="#C60C30" />
          <path d="M12 40 L37 39 L34 43 L14 43 Z" fill="#FFFFFF" />
          {/* Silver Patriot helmeted profile */}
          <path
            d="M27 24 Q39 15 54 22 L49 30 L52 34 L44 37 L42 44 L33 38 L37 30 Z"
            fill="#CBD5E1"
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M37 22 L49 23 L46 28 L36 27 Z" fill="#002244" />
          <polygon
            points="40,18 41.2,21 44.5,21 41.8,23 42.8,26 40,24.2 37.2,26 38.2,23 35.5,21 38.8,21"
            fill="#FFFFFF"
          />
        </>
      );

    case 'nyj': // New York Jets — Crisp emerald oval crest w/ swept supersonic jet & bold JETS wordmark
      return (
        <>
          <ellipse cx="32" cy="32" rx="23" ry="16" fill="#FFFFFF" stroke="#0B3B2B" strokeWidth="2" />
          <ellipse cx="32" cy="32" rx="20" ry="13.2" fill="none" stroke="#125740" strokeWidth="1.8" />
          {/* Supersonic jet fuselage & swept wing */}
          <path d="M15 31 L48 21 L41 31 L47 34 L25 36 L29 31 Z" fill="#125740" />
          <path d="M25 27 L34 21 L36 26 Z" fill="#125740" />
          <text
            x="32"
            y="43"
            textAnchor="middle"
            fill="#0F172A"
            fontWeight="900"
            fontSize="10.5"
            letterSpacing="0.8"
          >
            JETS
          </text>
        </>
      );

    case 'bal': // Baltimore — Fierce raven profile w/ metallic gold beak trim, scarlet eye & 'B' wing badge
      return (
        <>
          <path
            d="M10 24 Q24 14 41 19 L55 29 L41 35 L46 43 L28 45 L13 38 L17 31 Z"
            fill="#090D16"
            stroke="#9E7C0C"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Beak & plumage feather bevel */}
          <path d="M40 21 L54 29 L40 33 L42 27 Z" fill="#241773" stroke="#9E7C0C" strokeWidth="1.2" />
          <path d="M14 27 Q26 22 36 26" fill="none" stroke="#4C1D95" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="38" cy="25" r="2.3" fill="#EF4444" stroke="#FACC15" strokeWidth="1" />
          <text x="25.5" y="37" textAnchor="middle" fill="#FACC15" fontWeight="900" fontSize="13.5">
            B
          </text>
        </>
      );

    case 'cin': // Cincinnati — Bold athletic B with razor-sharp black Bengal tiger stripes
      return (
        <>
          <text
            x="32"
            y="45"
            textAnchor="middle"
            fill="#FB4F14"
            stroke="#090D16"
            strokeWidth="4.2"
            paintOrder="stroke"
            fontWeight="900"
            fontSize="38"
          >
            B
          </text>
          <path d="M21 21 L29 24 L21 27 Z" fill="#090D16" />
          <path d="M21 31 L30 34 L21 37 Z" fill="#090D16" />
          <path d="M36 22 L43 25 L35 28 Z" fill="#090D16" />
          <path d="M36 35 L44 38 L35 41 Z" fill="#090D16" />
        </>
      );

    case 'cle': // Cleveland — 3D shaded orange helmet w/ center stripe, brow vents & grey facemask cage
      return (
        <>
          <defs>
            <radialGradient id={`cle-h-${uid}`} cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#FF6B2B" />
              <stop offset="100%" stopColor="#D93200" />
            </radialGradient>
          </defs>
          <path
            d="M17 41 A17 17 0 1 1 49 38 L46 46 L23 46 Z"
            fill={`url(#cle-h-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* White-brown-white crown stripe */}
          <path d="M31 15 L36 15 L38 41 L32 41 Z" fill="#FFFFFF" />
          <path d="M33 15 L34.5 15 L36 41 L34 41 Z" fill="#311D00" />
          {/* Steel grey facemask cage */}
          <path
            d="M17 36 L11 40 L14 48 L27 48 M12 43 L25 43"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="38" cy="37" r="1.5" fill="#311D00" />
        </>
      );

    case 'pit': // Pittsburgh — Metallic steel ring medallion w/ bevelled gold, red & blue hypocycloids
      return (
        <>
          <circle cx="32" cy="32" r="22" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="3.2" />
          <circle cx="32" cy="32" r="19.5" fill="none" stroke="#0F172A" strokeWidth="1" />
          <path d="M32 14 Q34.2 21 40.5 23 Q34.2 25 32 31.5 Q29.8 25 23.5 23 Q29.8 21 32 14 Z" fill="#FFB612" stroke="#0F172A" strokeWidth="0.8" />
          <path d="M41.5 24 Q43.7 30.5 49.5 32.5 Q43.7 34.5 41.5 41 Q39.3 34.5 33.5 32.5 Q39.3 30.5 41.5 24 Z" fill="#C60C30" stroke="#0F172A" strokeWidth="0.8" />
          <path d="M32 33 Q34.2 39.5 40.5 41.5 Q34.2 43.5 32 50 Q29.8 43.5 23.5 41.5 Q29.8 39.5 32 33 Z" fill="#00539B" stroke="#0F172A" strokeWidth="0.8" />
          <text x="19.5" y="34.5" textAnchor="middle" fill="#090D16" fontWeight="900" fontSize="6.5">STEEL</text>
        </>
      );

    case 'hou': // Houston — Split bullhead w/ curved horns, bold crimson right half & lone star eye
      return (
        <>
          <path
            d="M11 16 Q17 26 19 36 L22 48 L32 52 L42 48 L45 36 Q47 26 53 16 Q44 21 38 22 L32 18 L26 22 Q20 21 11 16 Z"
            fill="#FFFFFF"
            stroke="#03202F"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M32 18 L38 22 Q44 21 53 16 Q47 26 45 36 L42 48 L32 52 Z"
            fill="#A71930"
          />
          {/* Deep navy brow & nose bridge accents */}
          <path d="M23 39 L32 49 L41 39 L32 43 Z" fill="#03202F" />
          <polygon
            points="25.5,28 26.8,31.2 30.2,31.2 27.5,33.2 28.5,36.4 25.5,34.4 22.5,36.4 23.5,33.2 20.8,31.2 24.2,31.2"
            fill="#03202F"
          />
          <circle cx="38.5" cy="32.5" r="2" fill="#FFFFFF" />
        </>
      );

    case 'ind': // Indianapolis — Brushed silver-white horseshoe w/ recessed metallic rim & 7 nail rivets
      return (
        <>
          <path
            d="M19 46 A16.5 16.5 0 1 1 45 46"
            fill="none"
            stroke="#001B3A"
            strokeWidth="10.2"
            strokeLinecap="round"
          />
          <path
            d="M19 46 A16.5 16.5 0 1 1 45 46"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="7.4"
            strokeLinecap="round"
          />
          {[
            [18, 41], [16.5, 31], [21, 21], [32, 16.5], [43, 21], [47.5, 31], [46, 41]
          ].map(([rx, ry], idx) => (
            <circle key={idx} cx={rx} cy={ry} r="1.5" fill="#002C5F" />
          ))}
        </>
      );

    case 'jax': // Jacksonville — Sculpted jaguar head w/ dark leopard spots, teal tongue & gold brow
      return (
        <>
          <path
            d="M12 24 L21 13 L35 16 L46 14 L53 26 L49 41 L35 50 L21 47 L13 37 Z"
            fill="#D7A22A"
            stroke="#101820"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Jaw shadow & cheek rosettes */}
          <path d="M18 35 L34 38 L47 34 L44 43 L34 48 L22 44 Z" fill="#101820" />
          <path d="M26 39 L40 39 L37 45 L29 45 Z" fill="#006778" />
          <circle cx="24" cy="27" r="2.6" fill="#101820" />
          <circle cx="24.6" cy="26.5" r="0.9" fill="#006778" />
          <circle cx="41" cy="27" r="2.6" fill="#101820" />
          <circle cx="40.4" cy="26.5" r="0.9" fill="#006778" />
          <circle cx="19" cy="21" r="1.5" fill="#101820" />
          <circle cx="33" cy="21" r="1.5" fill="#101820" />
          <circle cx="46" cy="22" r="1.5" fill="#101820" />
        </>
      );

    case 'ten': // Tennessee — Blazing crimson fireball tail + navy circle w/ 3 state stars & bold sword T
      return (
        <>
          <path d="M8 20 L29 14 L23 23 L12 26 Z" fill="#C8102E" />
          <path d="M9 28 L27 24 L22 33 L10 35 Z" fill="#C8102E" />
          <path d="M12 37 L27 34 L24 42 L13 43 Z" fill="#0C2340" />
          <circle cx="37" cy="32" r="17" fill="#0C2340" stroke="#FFFFFF" strokeWidth="2.4" />
          <circle cx="37" cy="32" r="13.8" fill="#4B92DB" />
          <polygon points="37,19 37.8,21.2 40,21.2 38.2,22.5 39,24.6 37,23.3 35,24.6 35.8,22.5 34,21.2 36.2,21.2" fill="#FFFFFF" />
          <circle cx="27.5" cy="35" r="1.7" fill="#FFFFFF" />
          <circle cx="46.5" cy="35" r="1.7" fill="#FFFFFF" />
          <path d="M29 26 H45 V30.5 H39.5 V44 H34.5 V30.5 H29 Z" fill="#FFFFFF" stroke="#0C2340" strokeWidth="1" />
        </>
      );

    case 'den': // Denver — Fierce swept bronco stallion w/ blazing sunset orange flowing mane & nostril
      return (
        <>
          <path
            d="M11 43 Q19 20 38 18 L54 27 L49 36 L37 35 L33 48 L19 46 Z"
            fill="#FFFFFF"
            stroke="#002244"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flowing blazing orange mane */}
          <path
            d="M13 38 Q20 14 43 17 L48 22 Q30 20 22 38 Z"
            fill="#FB4F14"
            stroke="#002244"
            strokeWidth="1.2"
          />
          <path d="M29 30 L45 31 L43 35 L31 35 Z" fill="#CBD5E1" />
          <circle cx="40" cy="25.5" r="1.8" fill="#FB4F14" />
          <circle cx="49" cy="30" r="1.2" fill="#002244" />
        </>
      );

    case 'kc': // Kansas City — Sharp chiseled arrowhead w/ black inner trim & interlocking KC
      return (
        <>
          <path
            d="M10 17 Q37 14 55 32 Q37 50 10 47 Q19 32 10 17 Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M15 21 Q35 19 49 32 Q35 45 15 43 Q22 32 15 21 Z"
            fill="none"
            stroke="#FFB81C"
            strokeWidth="1.4"
          />
          <text
            x="30"
            y="37.5"
            textAnchor="middle"
            fill="#E31837"
            stroke="#090D16"
            strokeWidth="1.2"
            paintOrder="stroke"
            fontWeight="900"
            fontSize="16.5"
            letterSpacing="-0.5"
          >
            KC
          </text>
        </>
      );

    case 'lv': // Las Vegas — Classic silver/black shield w/ crossed steel cutlasses & helmeted Raider crest
      return (
        <>
          <line x1="13" y1="14" x2="51" y2="50" stroke="#F8FAFC" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="51" y1="14" x2="13" y2="50" stroke="#F8FAFC" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M32 12 L49 18 Q49 40 32 53 Q15 40 15 18 Z" fill="#090D16" stroke="#A5ACAF" strokeWidth="2.6" />
          <path d="M19 21 H45 L42 29 H22 Z" fill="#A5ACAF" />
          <circle cx="32" cy="38" r="7.5" fill="#CBD5E1" stroke="#090D16" strokeWidth="1.2" />
          <path d="M27 36 L37 38 L37 41 L27 38 Z" fill="#090D16" />
          <text x="32" y="27.2" textAnchor="middle" fill="#090D16" fontWeight="900" fontSize="8.5" letterSpacing="0.5">
            RAIDERS
          </text>
        </>
      );

    case 'lac': // LA Chargers — Iconic curved dual-tone gold lightning arc w/ bright white core glow
      return (
        <>
          <path
            d="M10 43 Q23 13 54 19 Q39 29 52 40 Q30 28 10 43 Z"
            fill="#FFC20E"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M16 39 Q26 19 48 22 Q36 29 45 36 Q29 28 16 39 Z"
            fill="#FFE066"
          />
        </>
      );

    case 'dal': // Dallas — Bevelled 3D silver-rimmed Lone Star with navy blue outer field ring
      return (
        <>
          <polygon
            points="32,9 38.2,24 54,24.8 41.6,34.8 46,50 32,41 18,50 22.4,34.8 10,24.8 25.8,24"
            fill="#FFFFFF"
            stroke="#041E42"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon
            points="32,12 37.2,24.8 50.5,25.5 40.2,33.8 43.8,47 32,39.4 20.2,47 23.8,33.8 13.5,25.5 26.8,24.8"
            fill="none"
            stroke="#869397"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </>
      );

    case 'nyg': // NY Giants — Classic lowercase interlocking 'ny' athletic monogram w/ red trim
      return (
        <>
          <text
            x="32"
            y="42"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#A71930"
            strokeWidth="2.8"
            paintOrder="stroke"
            fontWeight="900"
            fontSize="28"
            letterSpacing="-1.8"
          >
            ny
          </text>
          <line x1="16" y1="47" x2="48" y2="47" stroke="#A71930" strokeWidth="3" strokeLinecap="round" />
        </>
      );

    case 'phi': // Philadelphia — Detailed midnight green & silver eagle head w/ fierce eye, beak & wing tips
      return (
        <>
          <path
            d="M10 22 L24 15 L44 21 L54 29 L46 34 L50 40 L21 48 L26 37 L12 35 L18 28 Z"
            fill="#FFFFFF"
            stroke="#004C54"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M14 25 L35 23 L43 27 L25 32 Z" fill="#A5ACAF" />
          <path d="M23 36 L44 33 L40 39 L24 43 Z" fill="#090D16" />
          <path d="M44 26 L53 29 L45 33 Z" fill="#FACC15" stroke="#090D16" strokeWidth="1" />
          <circle cx="39.5" cy="25.5" r="1.8" fill="#090D16" />
        </>
      );

    case 'was': // Washington — Bold bevelled gold stencil 'W' crest
      return (
        <>
          <polygon
            points="12,18 20,18 25,36 30,21 34,21 39,36 44,18 52,18 43,47 36,47 32,33 28,47 21,47"
            fill="#FFB612"
            stroke="#2D070F"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="15,20 19,20 24.5,39 30.5,23 33.5,23 39.5,39 45,20 49,20 41.5,45 37,45 32,30 27,45 22.5,45"
            fill="none"
            stroke="#FFF4CC"
            strokeWidth="1.2"
          />
        </>
      );

    case 'chi': // Chicago — Iconic Bears double-outlined burnt-orange Wishbone C
      return (
        <>
          <path
            d="M47 22 A17 17 0 1 0 47 42"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="11.5"
            strokeLinecap="round"
          />
          <path
            d="M47 22 A17 17 0 1 0 47 42"
            fill="none"
            stroke="#C83803"
            strokeWidth="8.2"
            strokeLinecap="round"
          />
        </>
      );

    case 'det': // Detroit — Rampant leaping silver lion w/ crisp white outline & Honolulu blue mane accents
      return (
        <>
          <path
            d="M12 45 L18 30 L27 16 L36 14 L48 18 L52 26 L44 31 L48 44 L41 46 L37 37 L30 39 L26 47 L19 47 L22 39 Z"
            fill="#E2E8F0"
            stroke="#0076B6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M29 19 L39 20 L44 25 L35 28 Z" fill="#FFFFFF" />
          <circle cx="44" cy="21" r="1.4" fill="#0076B6" />
        </>
      );

    case 'gb': // Green Bay — Classic hunter-green & gold stadium oval with crisp athletic G
      return (
        <>
          <ellipse cx="32" cy="32" rx="22.5" ry="16.5" fill="#FFB612" />
          <ellipse cx="32" cy="32" rx="19.5" ry="13.5" fill="#203731" />
          <text
            x="32"
            y="40.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontWeight="900"
            fontSize="24"
          >
            G
          </text>
        </>
      );

    case 'min': // Minnesota — Swept gold-trimmed Norseman horn curving smoothly across purple field
      return (
        <>
          <path
            d="M13 46 Q12 18 41 12 Q47 12 48 17 Q37 22 39 36 L47 44 Q33 38 13 46 Z"
            fill="#FFFFFF"
            stroke="#FFC62F"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M18 39 Q23 23 41 16" fill="none" stroke="#FFC62F" strokeWidth="2.4" strokeLinecap="round" />
        </>
      );

    case 'atl': // Atlanta — Sharp swooping crimson/silver Falcon silhouette forming an aggressive F
      return (
        <>
          <path
            d="M12 17 L53 23 L38 31 L50 41 L32 37 L24 50 L17 34 L25 27 L14 25 Z"
            fill="#FFFFFF"
            stroke="#090D16"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M17 20 L48 24 L35 30 L21 25 Z" fill="#A71930" />
          <path d="M28 33 L45 40 L31 36 Z" fill="#A71930" />
        </>
      );

    case 'car': // Carolina — Fierce electric-blue bordered prowling Panther head w/ bared fangs & eye slit
      return (
        <>
          <path
            d="M14 19 L25 14 L43 17 L53 31 L44 45 L22 45 L13 33 Z"
            fill="#090D16"
            stroke="#0085CA"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M23 24 L33 26 L30 30 Z" fill="#38BDF8" />
          <path d="M40 24 L48 26 L44 30 Z" fill="#38BDF8" />
          <path d="M27 36 H42 L39 42 H30 Z" fill="#E2E8F0" />
          <path d="M29 36 L31 41 L33 36 M36 36 L38 41 L40 36" fill="#090D16" />
        </>
      );

    case 'no': // New Orleans — Sculpted Old-Gold fleur-de-lis w/ black beveled inlay
      return (
        <>
          <path
            d="M32 10 Q40 22 36 35 Q48 22 52 36 Q44 43 36 40 L37 51 H27 L28 40 Q20 43 12 36 Q16 22 28 35 Q24 22 32 10 Z"
            fill="#FFFFFF"
            stroke="#101820"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M32 15 Q36 24 34 34 M16 35 Q23 28 29 36 M48 35 Q41 28 35 36"
            fill="none"
            stroke="#D3BC8D"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect x="24" y="36" width="16" height="3.5" rx="1" fill="#101820" />
        </>
      );

    case 'tb': // Tampa Bay — Tattered pewter-trimmed battle flag w/ detailed skull, crossed cutlasses & football
      return (
        <>
          <path d="M13 15 L52 13 L47 41 L17 44 Z" fill="#D50A0A" stroke="#34302B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="17" y1="49" x2="49" y2="17" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="47" y1="47" x2="17" y2="17" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="28" r="8.5" fill="#FFFFFF" stroke="#090D16" strokeWidth="1.4" />
          <rect x="28" y="25.5" width="2.8" height="2.8" rx="0.5" fill="#090D16" />
          <rect x="33.2" y="25.5" width="2.8" height="2.8" rx="0.5" fill="#090D16" />
          <ellipse cx="32" cy="39" rx="5" ry="3.2" fill="#92400E" stroke="#FFFFFF" strokeWidth="1" />
        </>
      );

    case 'ari': // Arizona — Swept fierce cardinal profile w/ crest feathers, sharp eye & golden beak
      return (
        <>
          <path
            d="M11 23 L26 14 L34 17 L41 13 L48 26 L23 47 L16 37 Z"
            fill="#FFFFFF"
            stroke="#090D16"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M17 24 L37 22 L33 28 L19 30 Z" fill="#97233F" />
          <polygon points="41,25 55,31 41,36" fill="#FFB612" stroke="#090D16" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="38" cy="25" r="2.2" fill="#090D16" />
          <circle cx="38.5" cy="24.5" r="0.8" fill="#FFFFFF" />
        </>
      );

    case 'la': // LA Rams — Ultra-Realistic Dimensional Curling Ram Horn & Chiseled Royal Blue Head Crest
      return (
        <>
          <defs>
            <linearGradient id={`la-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#003594" />
              <stop offset="100%" stopColor="#001844" />
            </linearGradient>
            <linearGradient id={`la-horn-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#FFF275" />
              <stop offset="35%" stopColor="#FFD100" />
              <stop offset="75%" stopColor="#FFA300" />
              <stop offset="100%" stopColor="#E67E00" />
            </linearGradient>
            <linearGradient id={`la-horn-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="50%" stopColor="#FFECA8" />
              <stop offset="100%" stopColor="#FFA300" />
            </linearGradient>
            <linearGradient id={`la-snout-${uid}`} x1="0%" y1="0%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#003594" />
              <stop offset="100%" stopColor="#002266" />
            </linearGradient>
          </defs>

          {/* Athletic Championship Shield Base */}
          <circle cx="32" cy="32" r="23" fill={`url(#la-bg-${uid})`} stroke="#FFA300" strokeWidth="2.2" />
          <circle cx="32" cy="32" r="21.2" fill="none" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.8" />

          {/* Ram Snout, Forehead & Chiseled Jaw Silhouette */}
          <path
            d="M26 23 L21 34 L18 36 L17.5 40 L22 42.5 L26 40 L29 41.5 L32 37 L30 33 Z"
            fill={`url(#la-snout-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Stylized Muzzle Plate & Nostril Slit */}
          <path d="M18.5 37 L20 37.8 L18.8 39.5 Z" fill="#001844" />
          <path d="M22 35 L26 38.5" stroke="#FFA300" strokeWidth="1.1" strokeLinecap="round" />

          {/* Fierce Angled Rams Golden Eye & Brow */}
          <path d="M24 28 L28.5 27.2 L29 29.5 L25 30.5 Z" fill="#FFD100" stroke="#001844" strokeWidth="0.8" />
          <circle cx="27" cy="28.5" r="0.9" fill="#001844" />
          <path d="M23 26.5 L29.5 25.5" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />

          {/* Dimensional Massive Sweeping Ram Horn (Curling from Crown down around Ear into Forward Hook) */}
          {/* Outer Horn Base Body */}
          <path
            d="M27 16 C35 12, 47 15, 50 25 C53 35, 47 46, 37 46 C30 46, 27 41, 30 36 C32 33, 37 34, 38 37 C39 40, 36 41.5, 34 41.5 C40 42.5, 46 38, 44 30 C42 22, 33 20, 27 21 Z"
            fill={`url(#la-horn-${uid})`}
            stroke="#001844"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {/* Horn Top Highlights & Inner Curl Ridges */}
          <path
            d="M28 17.5 C35 13.5, 45 16.5, 48 24.5 C50.5 32, 46 41, 38 42 C33 42, 31 38.5, 32 36"
            fill="none"
            stroke={`url(#la-horn-rim-${uid})`}
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Architectural Horn Relief Segments (Authentic 3-Tier Ridges) */}
          <path d="M36 15.5 L34 20" stroke="#001844" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M44 19 L40 23.5" stroke="#001844" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M49 26.5 L43 28" stroke="#001844" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M48 35 L43 33" stroke="#001844" strokeWidth="1.3" strokeLinecap="round" />

          {/* Stylized Bold Athletic 'LA' Wordmark Crest at Base */}
          <text
            x="32"
            y="52"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#001844"
            strokeWidth="2.2"
            paintOrder="stroke"
            fontWeight="900"
            fontSize="10.5"
            letterSpacing="1.2"
            fontFamily='"Chakra Petch", sans-serif'
          >
            LA
          </text>
        </>
      );

    case 'sf': // San Francisco — Crimson & metallic gold classic oval w/ bold interlocking 'SF'
      return (
        <>
          <ellipse cx="32" cy="32" rx="22.5" ry="16" fill="#B3995D" />
          <ellipse cx="32" cy="32" rx="19.5" ry="13.2" fill="#AA0000" stroke="#090D16" strokeWidth="1.2" />
          <text
            x="32"
            y="38.5"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#090D16"
            strokeWidth="1.2"
            paintOrder="stroke"
            fontWeight="900"
            fontSize="18.5"
            letterSpacing="-1"
          >
            SF
          </text>
        </>
      );

    case 'sea': // Seattle — Sleek layered Seahawk osprey profile w/ action green collar & bright eye
      return (
        <>
          <path
            d="M10 23 L42 19 L54 30 L45 36 L14 42 L18 33 Z"
            fill="#FFFFFF"
            stroke="#002244"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M14 27 L41 24 L46 28 L17 31 Z" fill="#A5ACAF" />
          <path d="M12 33 L45 31 L42 36 L14 39 Z" fill="#69BE28" />
          <circle cx="38" cy="26.5" r="2.3" fill="#69BE28" stroke="#002244" strokeWidth="1" />
        </>
      );

    default:
      return (
        <>
          <circle cx="32" cy="32" r="20" fill={c2} fillOpacity="0.35" />
          <text x="32" y="38" textAnchor="middle" fill={team.colors.text || '#FFFFFF'} fontWeight="900" fontSize="17">
            {team.abbreviation}
          </text>
        </>
      );
  }
};

export const TeamLogo: React.FC<TeamLogoProps> = ({ team, size = 44, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const primary = team.colors.primary || '#0F172A';
  const accent = team.colors.accent || '#FFFFFF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label={`${team.city} ${team.name} Logo`}
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor="#090D16" stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill={primary}
        stroke={accent}
        strokeWidth="3"
      />
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill={`url(#bg-${uid})`}
        opacity="0.35"
      />
      <rect
        x="5.2"
        y="5.2"
        width="53.6"
        height="53.6"
        rx="11"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      {renderEmblemMarkup(team, uid)}
    </svg>
  );
};

export const NflShieldLogo: React.FC<{ size?: number; className?: string }> = ({ size = 44, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-label="NFL Shield"
  >
    <path
      d="M32 3L57 12.5C57 42 45 55.5 32 61C19 55.5 7 42 7 12.5L32 3Z"
      fill="#F8FAFC"
      stroke="#0F172A"
      strokeWidth="2"
    />
    <path d="M32 7L53 15V31H11V15L32 7Z" fill="#013369" />
    <path d="M11 33H53C51.5 45 43 53.5 32 57.5C21 53.5 12.5 45 11 33Z" fill="#D50A0A" />
    <ellipse cx="32" cy="19" rx="5" ry="7.8" fill="#FFFFFF" />
    <line x1="32" y1="15" x2="32" y2="23" stroke="#013369" strokeWidth="1.3" />
    <circle cx="19" cy="18" r="1.5" fill="#FFFFFF" />
    <circle cx="23" cy="22" r="1.5" fill="#FFFFFF" />
    <circle cx="19" cy="26" r="1.5" fill="#FFFFFF" />
    <circle cx="45" cy="18" r="1.5" fill="#FFFFFF" />
    <circle cx="41" cy="22" r="1.5" fill="#FFFFFF" />
    <circle cx="45" cy="26" r="1.5" fill="#FFFFFF" />
    <text x="32" y="47.5" textAnchor="middle" fill="#FFFFFF" fontWeight="900" fontSize="14.5" letterSpacing="0.8">
      NFL
    </text>
  </svg>
);
