# Design review

The piece read against the owner's Design Reviewer Checklist (the Google Doc, read whole on 9 December 2026) and against
gestion's `STANDARD_Website_Design_and_Build.md`, on the plan, the list view and the sales desk.

## Direction (DS36)

Cerro Almagre is drawn as a surveyor's plan. Warm paper, one ink, hairline frames, lot numbers in a monospaced
face, a north arrow and a scale bar; statuses are hatched the way a draughtsman would mark them. The one accent is
almagre, the red ochre of a surveyor's pencil, and it is kept for the thing being pointed at: the chosen lot, the
eyebrow, the link under the pointer. The mark is a survey monument, a diamond with its point, and the same diamond is
the site's only ornament. The look it refuses is the software dashboard: gradient cards, pills, soft shadows on
white, an icon beside every heading. There is one animation, a lot that pulses when its status changes, because that
is the event the product exists to show; it runs four times and rests, and not at all under reduced motion.

## Registry rows applied (DS41, read before the first sketch)

- R58, hover states: every hover is measured in the browser at 4.5:1, with the white-on-light fault planted.
- R53, focus rings: the ring is ink on light grounds and paper on dark ones, and a Tab walk checks every stop.
- R51 and R36, checks that cannot fail: each detector is run on a planted fault in the same test. One plant of mine
  was not a fault (a paragraph that wrapped two words, not one) and one red came from the wrong cause; both were
  caught and fixed.
- R55, a control a first visit does not show: the floating CTA never appeared on a phone in the first build,
  because it hid whenever the contact section was partly on screen. The phone test caught it.
- R27, motion that never stops: the one animation runs four times and rests.
- R18, a bilingual audience: English and Spanish, with a switch in the header and in the phone menu.
- R12, the footer credit: LA3's wording, "Powered by GCG", is used; the wording question is still the owner's.

## The checklist: 94 items, 63 pass, 3 partial, 27 n/a, 1 open, 0 fail

Counted by the script that wrote this table.

| # | Section | Item | Verdict | Evidence |
|---|---|---|---|---|
| 1 | General | Preview is set and on the correct navigation item | n/a | A setting of another platform's dashboard. The preview is https://planmap.grafica.group, noindex |
| 2 | General | A favicon is uploaded | pass | favicon.svg, a 48 px PNG and an apple-touch icon, drawn from the mark by scripts/build.mjs |
| 3 | General | All pages have a title (h1) | pass | One h1 on the plan, the sign-in, the desk and the 404; read by the integration and e2e tests |
| 4 | General | Confirm time has been tracked | open | Not done by this session: a Clockify entry is the PM's to post |
| 5 | General | Images are not repeated on the same page | pass | No raster picture on any page; one drawing |
| 6 | ADA | Colors are ADA compliant | pass | 23 colour pairs measured in tests/unit (4.5:1 text, 3:1 graphics); axe reports no violation |
| 7 | ADA | Social icons have a hover color that passes ADA | n/a | No social icons |
| 8 | ADA | Site is navigable using the Tab key and focus states pass contrast | pass | e2e walks 40 Tab stops on the plan page, each must show a focus mark; the ring is ink on paper, paper on dark blocks |
| 9 | ADA | Text overlaying images or transparency passes ADA | pass | No text over pictures. Lot numbers sit on a solid halo of the lot's own fill, above the hatching |
| 10 | Design application | Design application is consistent across all applicable pages | pass | One stylesheet, one header, one footer, on the plan, sign-in, desk and 404 |
| 11 | Design application | Multiple border or CTA styles make sense together | pass | One button system: solid and outlined, same size, shape and motion |
| 12 | Design application | Sections with different colours work together | pass | Paper and ink alternate (DS22); the same two tones everywhere |
| 13 | Design application | Design rules applied to fonts, colours, spacing, borders are consistent | pass | Colours come from one token file; two faces; one 1.5 px ink line for every frame |
| 14 | Design application | Decisions confirmed against a brand guide or reference | partial | No brand guide exists for an invented client. The direction is written below and held to |
| 15 | Design application | Decisions are in line with the ticket | pass | Commission 2282's standards: map, list twin, admin, live update, SVG plan |
| 16 | Design application | All design requirements from the ticket are met | pass | DS29 floating CTA on phones, DS30 full-height menu, both under test |
| 17 | Design application | Anything left out is addressed in the notes | pass | README, Limits; and the three notes at the end of this file |
| 18 | Spacing | Spacing and margins between content are consistent | pass | Read at 375, 768 and 1440 in screenshots |
| 19 | Spacing | Spacing between columns is consistent, and with the edges | pass | One gutter variable per breakpoint |
| 20 | Spacing | No large gaps below the header or above the footer | pass | A gap under the desk's tiles was found in the screenshots and removed |
| 21 | Spacing | Hero height makes sense and is consistent | partial | There is no full-height hero (DS15): the first screen is the title and the working plan. A deliberate choice for an app page, noted for the owner |
| 22 | Navigation | Navigation links are spaced evenly | pass | One gap value |
| 23 | Navigation | Nav hover graphic is spaced well from the link text | pass | The brand's diamond appears under the link (DS11) |
| 24 | Navigation | Nav drop-down arrow is positioned evenly | n/a | No drop-down in the navigation |
| 25 | Navigation | Hamburger button and logo are vertically centred | pass | Same flex row, centred |
| 26 | Navigation | No unnecessary space above or below the logo | pass | Header height 64 and 72 px |
| 27 | Navigation | Logo is legible on all screen sizes | pass | On the desk under 480 px the wordmark gives way to the mark alone, so the header fits |
| 28 | Navigation | Hamburger passes ADA on the bar and on the panel | pass | Ink on paper in both states |
| 29 | CTAs | Text within buttons sits vertically centred | pass | inline-flex, centred, one line (DS6, DS7) |
| 30 | CTAs | CTA font is very legible | pass | Archivo 600 at 15 and 16 px |
| 31 | CTAs | Alt CTA styles have been filled out | pass | Outlined variant with its own hover; on dark blocks the solid one inverts |
| 32 | Heroes | Hero titles are vertically aligned | pass | Title and lead share a baseline grid on desktop |
| 33 | Heroes | Slider dots or arrows are visible | n/a | No slider |
| 34 | Heroes | Play and pause buttons are present | n/a | No video and no motion that plays by itself |
| 35 | Heroes | Shadows applied to text and buttons when needed | n/a | No text over a picture |
| 36 | Heroes | Hero images are not unnecessarily darkened | n/a | No hero picture |
| 37 | Heroes | Hero images are high quality | n/a | The plan is vector |
| 38 | Heroes | Page title and hero layout follow the same structure on all pages | pass | Eyebrow, then h1, on every page |
| 39 | Assets | Textures are high quality and seamless | pass | The two hatches are vector patterns |
| 40 | Assets | Animations are seamless | pass | One animation: a changed lot pulses four times and rests; off under reduced motion |
| 41 | Assets | Pseudo element application makes sense with the brand | pass | The diamond of the mark: eyebrow, nav hover, error marker |
| 42 | Assets | Pseudo elements are not covering content | pass | Read in screenshots |
| 43 | Assets | The correct logo has been applied | pass | The project's own mark; no client logo exists |
| 44 | Assets | Provided assets were used, or why not is noted | n/a | None provided. The existing static map was read as a starting point only; nothing was copied from it |
| 45 | Fonts | Font hierarchy is preserved | pass | h1 > h2 > h3 > p, set once |
| 46 | Fonts | Fonts match the brand | pass | Archivo and IBM Plex Mono, per the direction |
| 47 | Fonts | Correct fonts used if provided | n/a | None provided |
| 48 | Fonts | Consistent text casing from mobile to desktop | pass | Same rules at every width |
| 49 | Menus | Menu design reflects a print menu | n/a | Restaurant menus: not this kind of site |
| 50 | Menus | Menu design matches the homepage | n/a | As above |
| 51 | Menus | Menu dividers are spaced evenly | n/a | As above |
| 52 | Menus | Menu font hierarchy matches the site | n/a | As above |
| 53 | Cards | Hover effect on cards is on-brand | pass | Table rows warm to the paper tone; no dimming |
| 54 | Cards | Card spacing is even across screen sizes | pass | Tiles and stacked rows share one gap |
| 55 | Forms | Form control icons are legible and pass ADA | pass | The select arrow and the check marks are ink |
| 56 | Forms | Form fields and field text do not use red | pass | An error is ink, heavier, with its sentence under the field |
| 57 | Forms | Placeholder text is not cut off | pass | No placeholders: every field has a visible label above it |
| 58 | Popups | Overlay background matches the brand | pass | Ink at 62 % |
| 59 | Popups | The X close button passes ADA, also on hover | pass | The sheet's close button is ink on paper and inverts on hover; dialogs close by Cancel and Escape |
| 60 | Popups | CTAs within popups pass ADA and stand out | pass | Same button system; axe runs with the dialog open |
| 61 | Responsive nav | Navigation transitions smoothly from desktop to mobile | pass | Full navigation from 992 px; read at 991 and 992 |
| 62 | Responsive nav | Navbar and footer do not break | pass | The overflow test found the header 15 px too wide at 769 in Spanish; fixed |
| 63 | Responsive nav | Mobile spacer removed if the navbar overlays the hero | n/a | The header does not overlay |
| 64 | Responsive nav | Footer links are centred when they stack | pass | Centred under 769 px |
| 65 | Responsive nav | Address bar casing is consistent | n/a | No address bar |
| 66 | Responsive nav | The hamburger navigation keeps the desktop styles | pass | Same faces and colours |
| 67 | Responsive nav | No extra spacing above content with the hamburger | pass | Read in screenshots |
| 68 | Responsive nav | CTAs that become nav links on mobile underline on hover and active | pass | Menu links underline on hover and active |
| 69 | Responsive nav | Underlines sit further from the text than on desktop | pass | 8 px offset in the menu |
| 70 | Responsive nav | At most two mobile CTAs | pass | One floating CTA; an e2e test counts them |
| 71 | Responsive menus | Menu columns not too narrow on iPad | n/a | Restaurant menus |
| 72 | Responsive menus | Typography matches the brand guide's casing | n/a | As above |
| 73 | Responsive content | Split content does not overflow on tablet | pass | Overflow test at 769, 770, 991, 992, 1024 |
| 74 | Responsive content | Splits are not too narrow on iPad | pass | The card moves under the plan on tablets (BU3 test) |
| 75 | Responsive content | Space between sections is consistent on desktop and mobile | pass | One band padding |
| 76 | Responsive content | White space is even on all screen sizes | pass | Read in screenshots |
| 77 | Responsive content | Content and fonts do not break or overflow, especially at 769 | pass | The test that found the 769 fault now passes at ten widths |
| 78 | Responsive content | Pseudo elements translate across screen sizes | pass | Read in screenshots |
| 79 | Responsive content | No graphic asset is cut off on mobile | partial | On a phone the plan is shown at double size inside a scrolling frame, so part of it is outside the frame until scrolled. Deliberate: lots stay 24 px or more to touch |
| 80 | Responsive content | Split overlays alternate on interior pages | n/a | No split overlays |
| 81 | Responsive content | Tables are responsive and stack | pass | Rows become cards under 769 px and keep their table roles |
| 82 | Responsive general | Checked above and below all breakpoints | pass | 375, 390, 768, 769, 770, 991, 992, 1024, 1025, 1440 |
| 83 | Responsive general | Content and fonts checked at 770 | pass | In the overflow and orphan tests |
| 84 | Buildout | Cart button aligned right | n/a | No cart |
| 85 | Buildout | Heroes have no unnecessary dimmed overlays | n/a | No hero picture |
| 86 | Buildout | Social icons have ADA contrast and hover | n/a | No social icons |
| 87 | Buildout | Form calendar has ADA contrast | n/a | No calendar |
| 88 | Buildout | Popup team container is legible | n/a | No such popup |
| 89 | Buildout | PPB link hover is noticeable | n/a | Not this platform |
| 90 | Buildout | Map has brand colours and pin; directions button aligned | n/a | That item is about a location map. The plan here uses only the brand's tokens |
| 91 | Buildout | All hover states are legible at ADA contrast | pass | e2e hovers ten kinds of link and button and measures each at 4.5:1; a planted white-on-paper hover makes it fail |
| 92 | Buildout | All pages begin with an h1 | pass | As in General |
| 93 | Buildout | Mobile nav social icons match desktop | n/a | No social icons |
| 94 | Buildout | Hero heights are adjusted for mobile | pass | The intro has its own phone layout |

## Notes for the owner

1. **No full-height hero (DS15).** The first screen is the title and the plan itself. For an app page I judged the
   plan to be the hero. If the piece should open on a full-height hero, that is a design change, not a fix.
2. **DS37, curating during the build.** The pages were read in screenshots after the first full build and again after
   each fix, not section by section as they were built.
3. **Not read on real hardware.** Everything above was read in headless Chromium. No iPhone, no Safari, no real
   screen reader.
