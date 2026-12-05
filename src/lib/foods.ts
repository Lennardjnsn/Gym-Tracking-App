import type { Food } from '../db/types'

/**
 * Built-in foods (per 100 g / 100 ml, rounded averages from common German
 * nutrition tables). Branded products come from Open Food Facts.
 * Row: name, kcal, protein, carbs, fat, typical portion (g), portion name, search synonyms
 */
type Row = [name: string, kcal: number, protein: number, carbs: number, fat: number, servingG?: number, servingName?: string, synonyms?: string]

export interface FoodCategory {
  id: string
  label: string
  emoji: string
}

export const FOOD_CATEGORIES: FoodCategory[] = [
  { id: 'fleisch', label: 'Fleisch & Wurst', emoji: '🍗' },
  { id: 'fisch', label: 'Fisch', emoji: '🐟' },
  { id: 'milch', label: 'Milch & Eier', emoji: '🥚' },
  { id: 'kaese', label: 'Käse', emoji: '🧀' },
  { id: 'brot', label: 'Brot & Backwaren', emoji: '🍞' },
  { id: 'getreide', label: 'Reis, Nudeln & Co.', emoji: '🍚' },
  { id: 'kartoffel', label: 'Kartoffeln', emoji: '🥔' },
  { id: 'huelsen', label: 'Hülsenfrüchte & Tofu', emoji: '🫘' },
  { id: 'gemuese', label: 'Gemüse', emoji: '🥦' },
  { id: 'obst', label: 'Obst', emoji: '🍎' },
  { id: 'nuesse', label: 'Nüsse, Samen & Öle', emoji: '🥜' },
  { id: 'saucen', label: 'Saucen & Aufstriche', emoji: '🥫' },
  { id: 'suess', label: 'Süßes & Snacks', emoji: '🍫' },
  { id: 'getraenke', label: 'Getränke', emoji: '🥤' },
  { id: 'sport', label: 'Sportnahrung', emoji: '💪' },
  { id: 'gerichte', label: 'Gerichte & Fast Food', emoji: '🍝' },
  { id: 'kochen', label: 'Kochen & Backen', emoji: '🧂' },
]

const DB: Record<string, Row[]> = {
  fleisch: [
    ['Hähnchenbrust (roh)', 110, 23, 0, 1.5, 150, '1 Filet', 'Hähnchen Hühnchen Huhn Hühnerbrust Chicken Hähnchenfilet'],
    ['Hähnchenbrust (gebraten)', 160, 31, 0, 3.5, 130, '1 Filet', '*Hähnchen *Hühnchen *Huhn *Chicken Hähnchen Hühnchen Huhn Hühnerbrust Chicken Hähnchenfilet gegrillt'],
    ['Hähnchenschenkel (gebraten, mit Haut)', 230, 24, 0, 15, 150, '1 Schenkel', 'Hähnchenkeule Keule Chicken'],
    ['Hähnchen-Geschnetzeltes', 125, 22, 1, 4, 150, undefined, 'Geschnetzeltes Hähnchen'],
    ['Chicken Nuggets', 265, 15, 17, 15, 20, '1 Nugget', 'Nuggets Hähnchen'],
    ['Putenbrust (roh)', 105, 24, 0, 1, 150, '1 Filet', 'Pute Truthahn Putenfilet'],
    ['Putenbrust (gebraten)', 150, 32, 0, 2.5, 130, '1 Filet', '*Pute *Putenbrust Pute Truthahn Putenfilet'],
    ['Putenbrust-Aufschnitt', 105, 20, 1.5, 2, 15, '1 Scheibe', 'Aufschnitt Pute'],
    ['Rinderhackfleisch (mager, 5 %)', 125, 21, 0, 5, 125, undefined, 'Hackfleisch Hack Rinderhack'],
    ['Rinderhackfleisch (20 %)', 250, 17, 0, 20, 125, undefined, 'Hackfleisch Hack Rinderhack'],
    ['Hackfleisch (gemischt)', 260, 17, 0, 21, 125, undefined, '*Hackfleisch *Hack Hack halb und halb'],
    ['Rindersteak (roh)', 130, 22, 0, 4.5, 200, '1 Steak', 'Steak Rumpsteak Rind Hüftsteak'],
    ['Rindersteak (gebraten)', 185, 30, 0, 7, 180, '1 Steak', '*Steak Steak Rumpsteak Rind Hüftsteak'],
    ['Rindergulasch', 160, 26, 1, 6, 200, undefined, 'Gulasch Rind'],
    ['Schweinefilet (roh)', 110, 21, 0, 2.5, 150, undefined, 'Schwein Filet'],
    ['Schweineschnitzel (roh)', 105, 22, 0, 2, 150, '1 Schnitzel', 'Schnitzel Schwein'],
    ['Schnitzel (paniert, gebraten)', 230, 18, 12, 12, 180, '1 Schnitzel', 'Wiener Schnitzel paniert'],
    ['Kotelett (gebraten)', 220, 26, 0, 13, 180, '1 Kotelett', 'Schwein Kotelette'],
    ['Schweinebauch', 380, 14, 0, 36, 100, undefined, 'Bauchfleisch'],
    ['Bratwurst', 300, 13, 1, 27, 120, '1 Bratwurst', 'Wurst Rostbratwurst Grillwurst'],
    ['Wiener Würstchen', 270, 13, 1, 24, 50, '1 Würstchen', 'Würstchen Wiener Frankfurter Wurst'],
    ['Leberkäse', 290, 12, 0.5, 27, 100, '1 Scheibe', 'Fleischkäse'],
    ['Frikadelle', 240, 14, 9, 16, 80, '1 Frikadelle', 'Bulette Fleischpflanzerl Fleischküchle'],
    ['Bacon (gebraten)', 500, 35, 1.5, 40, 8, '1 Scheibe', 'Speck Frühstücksspeck'],
    ['Kochschinken', 110, 19, 1, 3.5, 20, '1 Scheibe', 'Schinken Aufschnitt'],
    ['Lachsschinken', 115, 21, 1, 3, 15, '1 Scheibe', 'Schinken Aufschnitt'],
    ['Rohschinken', 250, 27, 0.5, 16, 15, '1 Scheibe', 'Schwarzwälder Serrano Parmaschinken Schinken'],
    ['Salami', 380, 22, 1, 32, 10, '1 Scheibe', 'Wurst Aufschnitt'],
    ['Fleischwurst', 300, 12, 1, 28, 20, '1 Scheibe', 'Lyoner Mortadella Wurst Aufschnitt'],
    ['Leberwurst', 320, 13, 1.5, 29, 20, '1 Portion', 'Wurst Aufstrich'],
    ['Lammfleisch (gebraten)', 250, 25, 0, 17, 150, undefined, 'Lamm'],
    ['Ente (gebraten, mit Haut)', 335, 19, 0, 28, 200, undefined, 'Entenbrust'],
  ],
  fisch: [
    ['Lachs (roh)', 200, 20, 0, 13, 125, '1 Filet', 'Lachsfilet Fisch'],
    ['Lachs (gebraten)', 230, 25, 0, 14, 125, '1 Filet', '*Lachs Lachsfilet Fisch'],
    ['Räucherlachs', 180, 22, 0, 10, 50, '1 Portion', 'Lachs geräuchert Fisch'],
    ['Thunfisch (Dose, im eigenen Saft)', 110, 25, 0, 1, 130, '1 Dose', '*Thunfisch Thunfisch Tunfisch Fisch'],
    ['Thunfisch (Dose, in Öl, abgetropft)', 200, 25, 0, 11, 130, '1 Dose', 'Thunfisch Tunfisch Fisch'],
    ['Kabeljau / Seelachs', 80, 18, 0, 0.8, 150, '1 Filet', 'Dorsch Weißfisch Alaska Fischfilet Fisch'],
    ['Forelle', 115, 20, 0, 3.5, 150, '1 Filet', 'Fisch'],
    ['Makrele (geräuchert)', 230, 19, 0, 17, 100, undefined, 'Fisch'],
    ['Matjes', 260, 16, 0, 22, 60, '1 Filet', 'Hering Fisch'],
    ['Sardinen (Dose, in Öl)', 210, 24, 0, 13, 90, '1 Dose', 'Fisch'],
    ['Fischstäbchen', 200, 13, 18, 8, 30, '1 Stäbchen', 'Fisch'],
    ['Garnelen', 85, 19, 0, 1, 100, undefined, 'Shrimps Krabben Gambas Scampi'],
    ['Calamari (frittiert)', 210, 14, 13, 11, 150, undefined, 'Tintenfisch Tintenfischringe'],
  ],
  milch: [
    ['Ei (Größe M)', 145, 12.5, 0.7, 10, 60, '1 Ei', '*Ei *Eier Eier Hühnerei roh'],
    ['Ei (gekocht)', 150, 12.5, 0.7, 10, 60, '1 Ei', 'Eier gekochtes Frühstücksei hartgekocht'],
    ['Rührei', 190, 11, 1.5, 15, 120, '1 Portion (2 Eier)', 'Rühreier Eier'],
    ['Spiegelei', 195, 13.5, 0.5, 15, 65, '1 Spiegelei', 'Spiegeleier Eier'],
    ['Omelett', 155, 11, 1, 12, 150, '1 Omelett', 'Eier Omelette'],
    ['Eiklar', 50, 11, 0.7, 0.2, 33, '1 Eiklar', 'Eiweiß Eiweiss Eier'],
    ['Magerquark', 67, 12, 4, 0.3, 250, '1 Becher', '*Quark Quark Speisequark'],
    ['Speisequark (20 %)', 110, 12, 3.5, 5, 250, '1 Becher', 'Quark'],
    ['Skyr natur', 63, 11, 4, 0.2, 150, '1 Portion', 'Skyr'],
    ['Protein-Pudding', 75, 10, 6, 1.5, 200, '1 Becher', 'High Protein Pudding'],
    ['Griechischer Joghurt (10 %)', 120, 4, 4, 10, 150, undefined, 'Joghurt griechisch'],
    ['Griechischer Joghurt (2 %)', 75, 8, 4, 2, 150, undefined, 'Joghurt griechisch'],
    ['Naturjoghurt (1,5 %)', 47, 3.5, 4.5, 1.5, 150, undefined, '*Joghurt Joghurt'],
    ['Naturjoghurt (3,5 %)', 65, 3.5, 4.5, 3.5, 150, undefined, 'Joghurt'],
    ['Fruchtjoghurt', 95, 3.5, 14, 2.5, 150, '1 Becher', 'Joghurt'],
    ['Hüttenkäse', 98, 12.5, 3, 4, 200, '1 Becher', 'Körniger Frischkäse Cottage Cheese'],
    ['Milch (1,5 %)', 47, 3.4, 4.9, 1.5, 250, '1 Glas', '*Milch Milch fettarm'],
    ['Milch (3,5 %)', 64, 3.3, 4.8, 3.5, 250, '1 Glas', 'Milch Vollmilch'],
    ['Buttermilch', 37, 3.3, 4, 0.5, 250, '1 Glas'],
    ['Kefir', 60, 3.4, 4, 3.5, 250, '1 Glas'],
    ['Sahne (30 %)', 290, 2.4, 3.2, 30, 20, '1 EL', 'Schlagsahne Kochsahne'],
    ['Saure Sahne', 115, 3, 3.5, 10, 20, '1 EL', 'Schmand Sour Cream'],
    ['Crème fraîche', 300, 2.5, 2.5, 30, 20, '1 EL', 'Creme fraiche'],
    ['Milchreis', 115, 3.5, 19, 2.5, 200, '1 Becher'],
    ['Pudding (Vanille)', 105, 3, 17, 2.8, 125, '1 Becher', 'Vanillepudding Schokopudding'],
  ],
  kaese: [
    ['Gouda (45 %)', 365, 25, 0, 29, 30, '1 Scheibe', '*Käse Käse Scheibenkäse'],
    ['Käse light (30 %)', 270, 30, 0, 16, 30, '1 Scheibe', 'Käse leicht Gouda light'],
    ['Emmentaler', 380, 29, 0, 30, 30, '1 Scheibe', 'Käse Bergkäse Gruyère Comté Allgäuer'],
    ['Cheddar', 400, 25, 1, 33, 30, '1 Scheibe', 'Käse'],
    ['Mozzarella', 250, 18, 1, 19, 125, '1 Kugel', 'Käse'],
    ['Mozzarella light', 165, 19, 1, 9, 125, '1 Kugel', 'Käse'],
    ['Feta', 265, 17, 0.5, 21, 50, undefined, 'Schafskäse Hirtenkäse Käse'],
    ['Parmesan', 400, 33, 0, 29, 10, '1 EL (gerieben)', 'Käse Grana Padano'],
    ['Camembert', 300, 20, 0.5, 24, 30, '1 Ecke', 'Brie Käse'],
    ['Frischkäse (Doppelrahm)', 250, 5.5, 3.5, 23, 30, '1 Portion', 'Philadelphia Frischkäse'],
    ['Frischkäse light', 150, 8, 4, 11, 30, '1 Portion', 'Frischkäse'],
    ['Halloumi', 320, 22, 2, 25, 100, undefined, 'Grillkäse Käse'],
    ['Harzer Käse', 120, 27, 0, 0.5, 30, '1 Portion', 'Handkäse Käse'],
    ['Schmelzkäse-Scheibe', 280, 14, 6, 22, 20, '1 Scheibe', 'Scheiblettenkäse Toastkäse Käse'],
  ],
  brot: [
    ['Vollkornbrot', 220, 7.5, 40, 1.5, 50, '1 Scheibe', 'Brot Schwarzbrot'],
    ['Mischbrot', 230, 7, 45, 1.5, 50, '1 Scheibe', '*Brot Brot Graubrot Bauernbrot'],
    ['Weißbrot / Toast', 260, 8, 48, 3.5, 30, '1 Scheibe', '*Toast Toastbrot Toast Brot'],
    ['Vollkorntoast', 250, 9, 42, 4, 30, '1 Scheibe', 'Toast Brot'],
    ['Brötchen', 265, 8.5, 52, 1.5, 55, '1 Brötchen', 'Semmel Weckle Schrippe Weck'],
    ['Vollkornbrötchen', 245, 9, 43, 3, 60, '1 Brötchen', 'Körnerbrötchen Semmel'],
    ['Laugenbrezel', 270, 8, 52, 2.5, 80, '1 Brezel', 'Brezel Breze Brezn'],
    ['Croissant', 410, 8, 45, 21, 60, '1 Croissant', 'Hörnchen'],
    ['Laugencroissant', 390, 9, 42, 20, 75, '1 Laugencroissant', 'Laugenhörnchen Laugenstange Laugenbrötchen'],
    ['Baguette', 255, 8.5, 51, 1.5, 50, '1 Stück', 'Brot'],
    ['Knäckebrot', 345, 10, 60, 2, 10, '1 Scheibe'],
    ['Wrap (Weizen)', 300, 8, 50, 7, 60, '1 Wrap', 'Tortilla Fladen'],
    ['Fladenbrot', 270, 9, 54, 1.5, 100, '1 Stück', 'Pita'],
    ['Reiswaffel', 385, 8, 80, 3, 8, '1 Waffel', 'Reiswaffeln'],
    ['Bagel', 260, 10, 50, 1.5, 90, '1 Bagel'],
    ['Burger-Brötchen', 270, 9, 48, 4.5, 60, '1 Brötchen', 'Burgerbrötchen Bun'],
    ['Pfannkuchen', 220, 7, 30, 8, 80, '1 Pfannkuchen', 'Pancake Pancakes Eierkuchen Crêpe'],
  ],
  getreide: [
    ['Haferflocken', 370, 13.5, 59, 7, 60, '1 Portion', 'Hafer Oats'],
    ['Porridge (mit Milch)', 105, 4.5, 15, 3, 250, '1 Schale', 'Haferbrei Haferflocken'],
    ['Müsli (ohne Zucker)', 360, 10, 60, 7, 60, undefined, '*Müsli Müsli Muesli Bircher Birchermüsli Overnight Oats'],
    ['Knuspermüsli', 450, 8, 63, 17, 50, undefined, 'Granola Crunchy Müsli'],
    ['Cornflakes', 375, 7.5, 84, 1, 40, undefined, 'Flakes'],
    ['Reis (gekocht)', 130, 2.7, 28, 0.3, 200, undefined, '*Reis Basmati Jasmin Reis'],
    ['Reis (roh)', 350, 7, 78, 0.6, 75, '1 Portion', 'Basmati Jasmin Reis'],
    ['Vollkornreis (gekocht)', 125, 2.7, 26, 1, 200, undefined, 'Naturreis Reis'],
    ['Nudeln (gekocht)', 150, 5.5, 30, 1, 250, undefined, '*Nudeln *Pasta *Spaghetti Pasta Spaghetti Penne Fusilli Nudel'],
    ['Nudeln (roh)', 355, 12.5, 71, 1.5, 100, '1 Portion', 'Pasta Spaghetti Penne Fusilli Nudel'],
    ['Vollkornnudeln (gekocht)', 140, 6, 27, 1, 250, undefined, 'Pasta Nudeln'],
    ['Spätzle (gekocht)', 150, 5, 28, 2, 250, undefined, 'Spätzle Knöpfle'],
    ['Gnocchi', 150, 3.5, 32, 0.5, 200],
    ['Couscous (gekocht)', 115, 4, 23, 0.2, 200],
    ['Bulgur (gekocht)', 85, 3, 19, 0.2, 200],
    ['Quinoa (gekocht)', 120, 4.4, 21, 1.9, 185],
  ],
  kartoffel: [
    ['Kartoffeln (gekocht)', 75, 2, 16, 0.1, 90, '1 Kartoffel', '*Kartoffel *Kartoffeln Kartoffel Salzkartoffeln Pellkartoffeln Erdäpfel Ofenkartoffel Folienkartoffel Backkartoffel Salzkartoffel Pellkartoffel'],
    ['Süßkartoffel (gekocht)', 85, 1.6, 19, 0.1, 200, '1 Süßkartoffel', 'Süßkartoffeln'],
    ['Bratkartoffeln', 150, 2.5, 19, 7, 200, undefined, 'Kartoffeln gebraten'],
    ['Kartoffelpüree', 90, 2, 13, 3.5, 200, undefined, 'Püree Kartoffelbrei Stampf'],
    ['Pommes frites', 290, 3.5, 36, 14, 150, undefined, 'Pommes Fritten Fries'],
    ['Ofenpommes', 180, 2.5, 28, 6, 150, undefined, 'Pommes Backofen'],
    ['Kroketten', 200, 3, 26, 9, 100, undefined, 'Krokette'],
    ['Kartoffelsalat', 145, 2, 13, 9, 200, undefined, 'Salat Kartoffel'],
  ],
  huelsen: [
    ['Linsen (gekocht)', 115, 9, 17, 0.5, 150, undefined, 'Linse rote Linsen'],
    ['Kichererbsen (Dose, abgetropft)', 120, 7, 16, 2.5, 120, undefined, 'Kichererbse'],
    ['Kidneybohnen (Dose, abgetropft)', 105, 7.5, 15, 0.5, 120, undefined, 'Bohnen rote'],
    ['Weiße Bohnen (Dose)', 100, 7, 14, 0.5, 120, undefined, 'Bohnen'],
    ['Edamame', 120, 11, 9, 5, 100, undefined, 'Sojabohnen'],
    ['Tofu natur', 120, 13, 1.5, 7, 100, undefined, 'Tofu'],
    ['Räuchertofu', 160, 17, 2, 9, 100, undefined, 'Tofu geräuchert'],
    ['Tempeh', 190, 19, 9, 11, 100],
    ['Seitan', 140, 25, 6, 2, 100],
    ['Hummus', 250, 8, 14, 18, 50, '2 EL', 'Humus Kichererbsen'],
    ['Falafel', 330, 13, 31, 18, 25, '1 Bällchen', 'Falafelbällchen'],
    ['Sojaschnetzel (trocken)', 340, 50, 15, 1, 30, '1 Portion', 'Soja Granulat Sojahack'],
  ],
  gemuese: [
    ['Brokkoli', 35, 3, 3, 0.4, 200, undefined, 'Broccoli Gemüse'],
    ['Blumenkohl', 25, 2, 2.5, 0.3, 200, undefined, 'Gemüse'],
    ['Paprika', 30, 1, 5, 0.3, 150, '1 Paprika', 'Paprikaschote Gemüse'],
    ['Tomate', 18, 0.9, 3, 0.2, 80, '1 Tomate', 'Tomaten Gemüse'],
    ['Cherrytomaten', 20, 1, 3, 0.3, 100, undefined, 'Tomaten Kirschtomaten Cocktailtomaten'],
    ['Gurke', 12, 0.6, 2, 0.1, 100, undefined, 'Salatgurke Gurken'],
    ['Salat (gemischt)', 15, 1.3, 1.5, 0.2, 80, undefined, '*Salat Blattsalat Eisbergsalat Kopfsalat Feldsalat'],
    ['Rucola', 25, 2.6, 2, 0.7, 40, undefined, 'Rauke Salat'],
    ['Spinat', 23, 2.9, 1.1, 0.4, 150, undefined, 'Blattspinat Gemüse'],
    ['Möhre', 35, 0.8, 7, 0.2, 80, '1 Möhre', 'Karotte Karotten Möhren Mohrrübe'],
    ['Zucchini', 20, 1.6, 2, 0.4, 200, '1 Zucchini', 'Gemüse'],
    ['Aubergine', 20, 1.2, 3, 0.2, 250, '1 Aubergine', 'Gemüse'],
    ['Champignons', 22, 3, 0.6, 0.3, 100, undefined, 'Pilze Champignon'],
    ['Zwiebel', 30, 1.2, 5, 0.2, 80, '1 Zwiebel', 'Zwiebeln'],
    ['Knoblauch', 140, 6, 28, 0.1, 4, '1 Zehe', 'Knoblauchzehe'],
    ['Grüne Bohnen', 30, 2, 5, 0.2, 150, undefined, '*Bohnen Bohnen Brechbohnen'],
    ['Erbsen (TK)', 80, 5.5, 11, 0.5, 100, undefined, 'Erbsen'],
    ['Mais (Dose)', 85, 3, 15, 1.2, 140, '1 Dose (abgetropft)', 'Mais Maiskörner'],
    ['Rotkohl', 25, 1.5, 3.5, 0.2, 150, undefined, 'Blaukraut Rotkraut'],
    ['Sauerkraut', 20, 1.5, 1, 0.3, 150],
    ['Spargel', 20, 2, 2, 0.1, 250, undefined, 'Spargel weiß grün'],
    ['Kohlrabi', 25, 2, 4, 0.2, 150],
    ['Lauch', 30, 2, 3.5, 0.3, 150, undefined, 'Porree'],
    ['Rote Bete', 40, 1.5, 8, 0.1, 100, undefined, 'Rote Beete'],
    ['Kürbis (Hokkaido)', 60, 1.7, 12, 0.5, 200, undefined, 'Kürbis'],
    ['Rosenkohl', 40, 4.5, 3.3, 0.3, 150],
    ['Gemüsemischung (TK)', 45, 2.5, 6, 0.4, 200, undefined, 'Gemüse Mischgemüse Pfannengemüse'],
    ['Oliven', 140, 1, 1, 14, 30, undefined, 'Olive'],
    ['Gewürzgurke', 20, 0.5, 3, 0.1, 50, '1 Gurke', 'Essiggurke Gewürzgurken'],
  ],
  obst: [
    ['Banane', 95, 1.1, 21, 0.2, 120, '1 Banane', 'Bananen Obst'],
    ['Apfel', 55, 0.3, 12.5, 0.2, 180, '1 Apfel', 'Äpfel Obst'],
    ['Birne', 55, 0.4, 12.5, 0.3, 180, '1 Birne', 'Birnen Obst'],
    ['Orange', 47, 1, 9, 0.2, 180, '1 Orange', 'Orangen Apfelsine Obst'],
    ['Mandarine', 50, 0.7, 10, 0.3, 70, '1 Mandarine', 'Mandarinen Clementine Clementinen'],
    ['Kiwi', 60, 1, 11, 0.6, 75, '1 Kiwi', 'Kiwis'],
    ['Weintrauben', 70, 0.7, 16, 0.2, 125, undefined, 'Trauben'],
    ['Erdbeeren', 32, 0.7, 5.5, 0.4, 150, undefined, 'Erdbeere Beeren'],
    ['Heidelbeeren', 45, 0.6, 7.5, 0.6, 125, undefined, 'Blaubeeren Beeren'],
    ['Himbeeren', 35, 1.3, 4.8, 0.3, 125, undefined, 'Himbeere Beeren'],
    ['Beeren (gemischt, TK)', 45, 1, 8, 0.4, 125, undefined, 'Beerenmischung Beeren'],
    ['Ananas', 55, 0.5, 12, 0.2, 150],
    ['Mango', 60, 0.6, 13, 0.4, 150],
    ['Wassermelone', 30, 0.6, 7, 0.2, 300, '1 Stück', 'Melone'],
    ['Nektarine / Pfirsich', 45, 0.9, 9.5, 0.2, 130, '1 Stück', 'Pfirsich Nektarine'],
    ['Pflaumen', 50, 0.7, 10, 0.2, 35, '1 Pflaume', 'Pflaume Zwetschgen'],
    ['Kirschen', 63, 1, 13, 0.3, 125, undefined, 'Kirsche'],
    ['Datteln (getrocknet)', 285, 2, 66, 0.5, 8, '1 Dattel', 'Dattel'],
    ['Rosinen', 300, 2.5, 68, 0.5, 30, '1 Handvoll', 'Trockenobst'],
    ['Apfelmus', 75, 0.2, 17, 0.1, 100, undefined, 'Apfelmark'],
    ['Avocado', 160, 2, 2, 15, 70, '½ Avocado', 'Avocados'],
  ],
  nuesse: [
    ['Olivenöl', 884, 0, 0, 100, 10, '1 EL', 'Öl'],
    ['Rapsöl', 884, 0, 0, 100, 10, '1 EL', '*Öl Öl Sonnenblumenöl Bratöl Pflanzenöl'],
    ['Kokosöl', 880, 0, 0, 99, 10, '1 EL', 'Öl'],
    ['Butter', 740, 0.7, 0.6, 82, 10, '1 Portion', 'Butterflöckchen Süßrahmbutter Sauerrahmbutter'],
    ['Margarine', 710, 0.2, 0.4, 80, 10, '1 Portion', 'Halbfettmargarine'],
    ['Erdnussbutter', 600, 25, 14, 50, 15, '1 EL', 'Erdnussmus Peanut Butter'],
    ['Mandelmus', 630, 24, 7, 55, 15, '1 EL', 'Nussmus'],
    ['Mandeln', 600, 21, 6, 53, 25, '1 Handvoll', 'Mandel Nüsse'],
    ['Walnüsse', 680, 15, 7, 65, 25, '1 Handvoll', 'Walnuss Nüsse'],
    ['Cashewkerne', 580, 18, 30, 44, 25, '1 Handvoll', 'Cashews Nüsse'],
    ['Erdnüsse (geröstet)', 610, 26, 11, 50, 25, '1 Handvoll', 'Erdnuss Nüsse'],
    ['Haselnüsse', 650, 15, 10, 61, 25, '1 Handvoll', 'Haselnuss Nüsse'],
    ['Nussmischung', 610, 18, 12, 53, 30, '1 Handvoll', '*Nüsse gemischt'],
    ['Studentenfutter', 480, 13, 38, 30, 30, '1 Handvoll', 'Nüsse Rosinen Trail Mix'],
    ['Chiasamen', 490, 17, 8, 31, 15, '1 EL', 'Chia'],
    ['Leinsamen', 530, 18, 2, 42, 10, '1 EL'],
    ['Sonnenblumenkerne', 590, 22, 12, 50, 15, '1 EL', 'Kerne'],
    ['Kürbiskerne', 580, 30, 5, 49, 15, '1 EL', 'Kerne'],
  ],
  saucen: [
    ['Ketchup', 110, 1.2, 24, 0.2, 15, '1 EL'],
    ['Mayonnaise', 680, 1, 2, 75, 15, '1 EL', 'Mayo Majo'],
    ['Senf', 80, 5.5, 5, 4, 10, '1 TL'],
    ['Pesto (Genovese)', 480, 5, 6, 48, 30, '2 EL', 'Pesto Basilikum'],
    ['Tomatensauce', 50, 1.5, 7, 1.5, 125, undefined, 'Tomatensoße Pastasauce Passata Sugo'],
    ['Sojasauce', 60, 8, 5, 0.5, 10, '1 EL', 'Sojasoße'],
    ['Barbecuesauce', 170, 1, 40, 0.5, 15, '1 EL', 'BBQ Sauce Grillsauce'],
    ['Tzatziki', 90, 4, 4, 6.5, 50, '2 EL', 'Zaziki Joghurtsauce Joghurtsoße Joghurtdip Knoblauchsoße Knoblauchsauce Kräutersoße'],
    ['Salatdressing (Essig & Öl)', 330, 0.3, 6, 33, 15, '1 EL', 'Dressing Vinaigrette'],
    ['Bratensoße', 45, 1.5, 6, 1.8, 50, undefined, 'Soße Sauce Bratensauce'],
    ['Honig', 305, 0.4, 76, 0, 10, '1 TL'],
    ['Marmelade', 250, 0.4, 60, 0.1, 20, '1 EL', 'Konfitüre Fruchtaufstrich'],
    ['Nuss-Nougat-Creme', 540, 6, 57, 31, 15, '1 EL', 'Nutella Schokocreme'],
    ['Zucker', 400, 0, 100, 0, 5, '1 TL'],
    ['Ahornsirup', 260, 0, 67, 0, 20, '1 EL', 'Sirup'],
  ],
  suess: [
    ['Schokoriegel', 480, 6, 60, 23, 50, '1 Riegel', 'Snickers Mars Twix Bounty Kitkat KitKat Milkyway Duplo Hanuta Kinderriegel Balisto Lion Toffifee'],
    ['Tiramisu', 280, 5, 28, 16, 120, '1 Portion', 'Tiramisù'],
    ['Apfelstrudel', 230, 3, 32, 10, 150, '1 Stück', 'Strudel'],
    ['Vanillesoße', 110, 3, 15, 4, 80, '1 Portion', 'Vanillesauce'],
    ['Bananenbrot', 300, 5, 45, 11, 80, '1 Scheibe', 'Bananabread Bananenkuchen'],
    ['Brownie', 410, 5, 50, 21, 60, '1 Brownie', 'Brownies'],
    ['Cookie', 480, 6, 62, 23, 30, '1 Cookie', 'Cookies Plätzchen'],
    ['Waffel', 350, 6, 45, 16, 60, '1 Waffel', 'Waffeln'],
    ['Croissant mit Schokolade', 420, 7, 46, 23, 70, '1 Croissant', 'Schokocroissant Schokoladencroissant Pain au chocolat'],
    ['Zartbitterschokolade (70 %)', 580, 8, 33, 43, 20, '2 Stück', 'Schokolade dunkel Kochschokolade Bitterschokolade Kuvertüre'],
    ['Milchschokolade', 535, 7, 57, 30, 25, '4 Stück', '*Schokolade Schokolade Schoki'],
    ['Gummibärchen', 340, 7, 77, 0.2, 25, '1 Handvoll', 'Gummibären Fruchtgummi Haribo'],
    ['Chips', 535, 6, 50, 34, 30, '1 Handvoll', 'Kartoffelchips Crisps'],
    ['Salzstangen', 380, 10, 77, 3, 30, '1 Handvoll', 'Salzbrezeln'],
    ['Popcorn (gesalzen)', 480, 9, 58, 24, 30, '1 Handvoll', 'Popcorn'],
    ['Butterkekse', 440, 7, 73, 12, 10, '1 Keks', 'Kekse Keks'],
    ['Rührkuchen', 400, 6, 50, 20, 80, '1 Stück', 'Kuchen Marmorkuchen'],
    ['Käsekuchen', 250, 7, 25, 13, 120, '1 Stück', 'Kuchen Cheesecake'],
    ['Muffin', 400, 6, 50, 19, 90, '1 Muffin', 'Muffins'],
    ['Donut', 410, 5, 50, 21, 60, '1 Donut', 'Berliner Krapfen'],
    ['Speiseeis (Vanille)', 200, 3.5, 24, 10, 100, '2 Kugeln', '*Eis Eiscreme Eis Kugel'],
    ['Müsliriegel', 410, 6, 65, 14, 25, '1 Riegel', 'Riegel Getreideriegel'],
  ],
  getraenke: [
    ['Radler', 45, 0.3, 9, 0, 500, '1 Flasche (0,5 l)', 'Alster Radler Russ'],
    ['Weißbier', 45, 0.5, 3.5, 0, 500, '1 Glas (0,5 l)', 'Weizen Weizenbier Hefeweizen Weissbier'],
    ['Sekt / Prosecco', 80, 0.2, 3, 0, 100, '1 Glas', 'Sekt Prosecco Champagner Aperol Spritz Hugo'],
    ['Espresso', 2, 0.1, 0, 0, 30, '1 Espresso', 'Espressi Ristretto'],
    ['Club-Mate', 20, 0, 5, 0, 500, '1 Flasche (0,5 l)', 'Mate Clubmate Matetee Mate-Tee'],
    ['Kombucha', 15, 0, 3.5, 0, 330, '1 Flasche (330 ml)', ''],
    ['Orangensaft', 45, 0.7, 9, 0.2, 250, '1 Glas', '*Saft O-Saft Saft'],
    ['Apfelsaft', 45, 0.1, 10, 0.1, 250, '1 Glas', 'Saft'],
    ['Apfelschorle', 24, 0, 5.5, 0, 330, '1 Glas', 'Schorle'],
    ['Cola', 42, 0, 10.6, 0, 330, '1 Dose', 'Coca-Cola Coke'],
    ['Cola Zero', 0.3, 0, 0, 0, 330, '1 Dose', 'Cola light Coke zero'],
    ['Limonade', 40, 0, 10, 0, 330, '1 Dose', 'Fanta Sprite Limo'],
    ['Energy Drink', 45, 0, 11, 0, 250, '1 Dose', 'Red Bull Monster'],
    ['Eistee', 28, 0, 7, 0, 330, '1 Glas', 'Ice Tea'],
    ['Bier', 43, 0.5, 3, 0, 500, '1 Flasche', 'Pils Helles'],
    ['Alkoholfreies Bier', 25, 0.4, 5, 0, 500, '1 Flasche', 'Bier alkoholfrei'],
    ['Wein (rot)', 85, 0.1, 2.6, 0, 200, '1 Glas', '*Wein Rotwein'],
    ['Wein (weiß)', 82, 0.1, 2.6, 0, 200, '1 Glas', 'Weißwein'],
    ['Kaffee (schwarz)', 2, 0.2, 0, 0, 200, '1 Tasse', '*Kaffee Kaffee Espresso Americano'],
    ['Kaffee mit Milch', 15, 1, 1.5, 0.5, 200, '1 Tasse', 'Kaffee'],
    ['Cappuccino', 40, 2, 3, 2, 200, '1 Tasse', 'Kaffee'],
    ['Latte Macchiato', 50, 2.8, 4, 2.5, 300, '1 Glas', 'Latte Kaffee Milchkaffee'],
    ['Kakao', 80, 3.5, 11, 2, 250, '1 Tasse', 'Schokomilch Trinkschokolade'],
    ['Haferdrink', 45, 0.5, 7, 1.5, 250, '1 Glas', 'Hafermilch'],
    ['Sojadrink', 40, 3.5, 1.5, 2, 250, '1 Glas', 'Sojamilch'],
    ['Mandeldrink', 15, 0.5, 0.3, 1.2, 250, '1 Glas', 'Mandelmilch'],
    ['Smoothie', 55, 0.6, 12, 0.2, 250, '1 Flasche'],
    ['Tee (ungesüßt)', 1, 0, 0, 0, 250, '1 Tasse', '*Tee Tee'],
    ['Wasser', 0, 0, 0, 0, 500, '1 Flasche (0,5 l)', '*Wasser Mineralwasser Sprudel Leitungswasser Sprudelwasser'],
  ],
  sport: [
    ['Whey Protein (Pulver)', 380, 78, 6, 5, 30, '1 Messlöffel', '*Whey *Proteinpulver Proteinpulver Eiweißpulver Whey Protein'],
    ['Proteinshake (mit Milch 1,5 %)', 77, 10, 5, 1.8, 330, '1 Shake', 'Shake Protein Eiweißshake'],
    ['Proteinshake (mit Wasser)', 35, 7, 0.5, 0.5, 330, '1 Shake', '*Proteinshake *Shake Shake Protein Eiweißshake'],
    ['Veganes Proteinpulver', 370, 70, 10, 6, 30, '1 Messlöffel', 'Protein Pulver vegan'],
    ['Casein (Pulver)', 360, 80, 5, 2, 30, '1 Messlöffel', 'Protein Kasein'],
    ['Proteinriegel', 360, 32, 30, 12, 60, '1 Riegel', 'Protein Riegel'],
    ['Protein-Chips', 400, 40, 35, 10, 30, '1 Tüte', 'Protein Chips'],
  ],
  gerichte: [
    ['Hotdog', 245, 10, 25, 12, 120, '1 Hotdog', 'Hot Dog Hotdogs'],
    ['Burrito', 200, 8, 25, 7, 300, '1 Burrito', 'Burritos'],
    ['Tacos', 220, 9, 20, 11, 90, '1 Taco', 'Taco'],
    ['Nachos mit Käse', 330, 8, 35, 18, 150, '1 Portion', 'Nachos Tortillachips'],
    ['Pad Thai', 160, 7, 22, 5, 400, '1 Portion', 'Padthai Pad-Thai'],
    ['Ramen / Nudelsuppe', 90, 5, 11, 3, 500, '1 Schale', 'Ramen Nudelsuppe Pho Udon Misosuppe'],
    ['Frühlingsrolle', 220, 5, 25, 11, 60, '1 Rolle', 'Frühlingsrollen Springroll'],
    ['Club Sandwich', 240, 12, 22, 11, 250, '1 Sandwich', 'Clubsandwich Sandwich'],
    ['Tortellini (gefüllt, gekocht)', 170, 7, 25, 4.5, 250, '1 Portion', 'Tortelloni Ravioli Maultaschen'],
    ['Sahnesoße', 150, 2, 5, 13, 80, '1 Portion', 'Sahnesauce Rahmsoße Rahmsauce Käsesoße Käsesauce Hollandaise Sauce Hollandaise'],
    ['Ofengemüse', 70, 1.8, 8, 3.5, 250, '1 Portion', 'Grillgemüse Röstgemüse Gemüsepfanne Ofengemuse'],
    ['Shakshuka', 110, 6.5, 6, 7, 300, '1 Portion', 'Shakshouka'],
    ['Kimchi', 20, 1.5, 3, 0.5, 50, '1 Portion', 'Kimchee'],
    ['Cevapcici', 250, 16, 2, 20, 150, '5 Stück', 'Ćevapčići Cevapcici Köfte Kofta'],
    ['Djuvec-Reis', 150, 3, 28, 3, 200, '1 Portion', 'Djuvec Djuvecreis Tomatenreis'],
    ['Fish and Chips', 230, 10, 22, 12, 350, '1 Portion', 'Backfisch Fish&Chips'],
    ['Auflauf (Nudeln/Kartoffeln)', 160, 7, 17, 7, 350, '1 Portion', 'Nudelauflauf Kartoffelauflauf Gratin Kartoffelgratin Auflauf'],
    ['Schnitzel mit Pommes', 260, 13, 22, 13, 450, '1 Portion', 'Schnitzelteller'],
    ['Tomatensuppe', 45, 1, 7, 1.5, 300, '1 Teller', 'Kürbissuppe Kartoffelsuppe Cremesuppe'],
    ['Pizza Margherita', 250, 10, 30, 9, 350, '1 Pizza', '*Pizza Pizza'],
    ['Pizza Salami', 270, 11, 29, 12, 350, '1 Pizza', 'Pizza'],
    ['Döner Kebab', 215, 12, 20, 9, 400, '1 Döner', 'Döner Kebap'],
    ['Dürüm', 220, 12, 22, 9, 400, '1 Dürüm', 'Döner Yufka'],
    ['Burger (Fast Food)', 255, 13, 25, 11, 220, '1 Burger', '*Burger Hamburger Cheeseburger'],
    ['Currywurst (mit Sauce)', 215, 9, 9, 16, 250, '1 Portion', 'Currywurst'],
    ['Gyros', 210, 17, 2, 15, 200, '1 Portion', 'Gyros Fleisch'],
    ['Spaghetti Bolognese', 135, 7, 17, 4, 400, '1 Teller', 'Bolognese Nudeln'],
    ['Spaghetti Carbonara', 200, 8, 22, 9, 400, '1 Teller', 'Carbonara Nudeln'],
    ['Lasagne', 150, 8, 12, 8, 350, '1 Portion'],
    ['Chili con Carne', 110, 8, 9, 4.5, 350, '1 Teller', 'Chili'],
    ['Hähnchen-Curry mit Reis', 140, 8, 17, 4, 450, '1 Teller', 'Curry Reis Chicken'],
    ['Gebratene Nudeln (asiatisch)', 170, 6, 22, 6, 400, '1 Portion', 'Asia Nudeln Bami Goreng'],
    ['Gebratener Reis (asiatisch)', 165, 5, 25, 5, 400, '1 Portion', 'Nasi Goreng Asia Reis'],
    ['Sushi', 150, 6, 28, 1.5, 25, '1 Stück', 'Maki Nigiri'],
    ['Poke Bowl', 140, 8, 18, 4, 450, '1 Bowl', 'Bowl'],
    ['Chicken Wrap', 210, 12, 22, 8, 250, '1 Wrap', 'Wrap Hähnchen'],
    ['Belegtes Brötchen (Käse)', 270, 11, 30, 11, 120, '1 Brötchen', 'Käsebrötchen Sandwich'],
    ['Belegtes Brötchen (Schinken)', 240, 12, 30, 7, 120, '1 Brötchen', 'Schinkenbrötchen Sandwich'],
    ['Caesar Salad mit Hähnchen', 130, 9, 6, 8, 300, '1 Portion', 'Salat Caesar'],
    ['Nudelsalat', 180, 4, 18, 10, 200, undefined, 'Salat Nudeln'],
    ['Gemüsesuppe', 35, 1.5, 5, 1, 300, '1 Teller', 'Suppe'],
    ['Linsensuppe', 85, 5, 11, 2, 350, '1 Teller', 'Linseneintopf Erbsensuppe Erbseneintopf Bohnensuppe Bohneneintopf Eintopf Dal'],
    ['Thunfischsalat', 160, 14, 4, 10, 200, '1 Portion', 'Thunfisch-Salat'],
    ['Eis am Stiel (Schoko)', 300, 4, 28, 19, 80, '1 Eis', 'Magnum Stieleis Eis am Stiel Cornetto Nogger'],
    ['Linseneintopf', 90, 5, 12, 2, 400, '1 Teller', 'Eintopf Linsen'],
    ['Kaiserschmarrn', 230, 7, 30, 9, 250, '1 Portion'],
  ],
  kochen: [
    ['Weizenmehl (Type 405)', 345, 10, 72, 1, 15, '1 EL', '*Mehl Mehl Weizenmehl Type 550 Dinkelmehl'],
    ['Vollkornmehl', 330, 12, 60, 2.5, 15, '1 EL', 'Weizenvollkornmehl Dinkelvollkornmehl Vollkorn Mehl'],
    ['Speisestärke', 350, 0.5, 86, 0.1, 10, '1 EL', 'Stärke Maisstärke Mondamin'],
    ['Paniermehl', 360, 11, 72, 2, 10, '1 EL', 'Semmelbrösel Panko'],
    ['Grieß', 335, 11, 69, 1, 15, '1 EL', 'Hartweizengrieß Weichweizengrieß'],
    ['Polenta (trocken)', 350, 8, 76, 1.5, 60, '1 Portion', 'Maisgrieß Polenta'],
    ['Hefe (frisch)', 75, 12, 1, 1, 42, '1 Würfel', 'Hefe Trockenhefe'],
    ['Passierte Tomaten', 30, 1.3, 4.5, 0.2, 500, '1 Packung', 'passiert Passata Tomaten'],
    ['Tomaten (Dose, gehackt)', 22, 1.2, 3.5, 0.2, 400, '1 Dose', 'Dosentomaten stückige Tomaten geschälte Tomaten Pizzatomaten'],
    ['Tomatenmark', 85, 4.5, 13, 0.5, 15, '1 EL', 'Tomatenpüree'],
    ['Gemüsebrühe (zubereitet)', 5, 0.3, 0.6, 0.2, 250, '1 Tasse', '*Brühe Brühe Bouillon Fond Hühnerbrühe Rinderbrühe Fleischbrühe Gemüsefond'],
    ['Kokosmilch', 180, 1.6, 3, 18, 400, '1 Dose', '*Kokosmilch Kokosnussmilch'],
    ['Kokosmilch (light)', 70, 0.7, 2, 6.5, 400, '1 Dose', 'Kokosmilch fettreduziert'],
    ['Kochsahne (15 %)', 165, 3, 4, 15, 200, '1 Becher', 'Cremefine Kochcreme Cuisine'],
    ['Schmand (24 %)', 240, 2.7, 3.5, 24, 200, '1 Becher', 'Schmand'],
    ['Reibekäse', 360, 26, 0, 28, 30, '1 Handvoll', 'geriebener Käse gerieben Pizzakäse Emmentaler Gratinkäse'],
    ['Speckwürfel', 300, 15, 0.5, 27, 125, '1 Packung', '*Speck Speck Schinkenwürfel Bauchspeck durchwachsener Pancetta Guanciale'],
    ['Chorizo', 455, 24, 2, 39, 30, '3 Scheiben'],
    ['Ghee', 900, 0, 0, 100, 10, '1 EL', 'Butterschmalz'],
    ['Kartoffeln (roh)', 75, 2, 16, 0.1, 90, '1 Kartoffel', 'Kartoffel Kartoffeln roh festkochend mehligkochend'],
    ['Couscous (roh)', 355, 12, 72, 2, 60, '1 Portion', 'Couscous trocken'],
    ['Bulgur (roh)', 340, 12, 69, 1.5, 60, '1 Portion', 'Bulgur trocken'],
    ['Quinoa (roh)', 365, 14, 64, 6, 60, '1 Portion', 'Quinoa trocken'],
    ['Linsen (roh)', 315, 24, 48, 1.5, 60, '1 Portion', 'rote Linsen Tellerlinsen Berglinsen trocken'],
    ['Reisnudeln (roh)', 360, 6, 80, 1, 60, '1 Portion', 'Reisnudeln'],
    ['Glasnudeln (roh)', 350, 0.2, 86, 0.1, 50, '1 Portion', 'Glasnudeln'],
    ['Lasagneplatten (roh)', 355, 12, 72, 1.5, 25, '1 Platte', 'Lasagneplatte Lasagneblätter'],
    ['Wraps (Weizentortilla)', 300, 8, 50, 7, 60, '1 Wrap', 'Wrap Tortilla Tortillas Fajita'],
    ['Ingwer', 80, 1.8, 18, 0.8, 10, '1 Stück', 'Ingwerwurzel'],
    ['Zitronensaft', 25, 0.4, 7, 0.1, 15, '1 EL', 'Zitrone Limette Limettensaft'],
    ['Weißkohl', 25, 1.3, 4.2, 0.2, 100, undefined, 'Kohl Spitzkohl Weisskohl'],
    ['Sellerie', 18, 1, 2.5, 0.2, 100, undefined, 'Staudensellerie Knollensellerie Stangensellerie'],
    ['Vanillezucker', 400, 0, 100, 0, 8, '1 Päckchen', 'Vanillinzucker'],
  ],
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c]!)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const BUILTIN_FOODS: Food[] = Object.entries(DB).flatMap(([category, rows]) =>
  rows.map(([name, kcal, protein, carbs, fat, servingG, servingName, synonyms]) => ({
    id: `b:${slug(name)}`,
    name,
    per100: { kcal, protein, carbs, fat },
    servingG,
    servingName,
    category,
    synonyms,
    source: 'builtin' as const,
    useCount: 0,
  })),
)

export const normalize = (s: string) =>
  s
    .toLocaleLowerCase('de')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

export const tokens = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean)

/** Simple German stemming for plurals and adjective endings ("Eier" → "ei", "gebratene" → "gebraten"). */
export function stem(w: string): string {
  if (w === 'eier') return 'ei'
  for (const suf of ['ern', 'en', 'er', 'es', 'e', 'n', 's']) if (w.length - suf.length >= 4 && w.endsWith(suf)) return w.slice(0, -suf.length)
  return w
}

export function wordScore(q: string, hay: string[]): number {
  const s = stem(q)
  let best = 0
  for (const h of hay) {
    if (h === q || h === s || stem(h) === s) return 3
    if (h.startsWith(s) && s.length >= 2) best = Math.max(best, 2)
    else if (s.length >= 4 && h.includes(s)) best = Math.max(best, 1)
  }
  return best
}

/**
 * How well a food matches a query (0 = not at all).
 * `strict`: every query word must match (search box); otherwise partial matches count (meal descriptions).
 */
export function foodScore(f: Pick<Food, 'name' | 'brand' | 'synonyms'>, query: string, strict = true): number {
  const q = tokens(query)
  if (!q.length) return 0
  const nameT = tokens(`${f.name} ${f.brand ?? ''}`)
  const syn = f.synonyms ?? ''
  const allT = [...nameT, ...tokens(syn)]
  // "*Word" in synonyms marks the default food for that word ("Hähnchen" → Hähnchenbrust)
  const primary = syn.includes('*') ? syn.split(/\s+/).filter((w) => w.startsWith('*')).map((w) => normalize(w.slice(1))) : []
  let sum = 0
  let hits = 0
  for (const w of q) {
    const s = Math.max(wordScore(w, nameT) + 0.5 * Math.sign(wordScore(w, nameT)), wordScore(w, allT))
    if (s === 0 && strict) return 0
    if (s > 0) hits++
    sum += s
  }
  if (!hits) return 0
  if (primary.length && q.length === 1 && q.some((w) => primary.includes(w) || primary.includes(stem(w)) || primary.some((p) => stem(p) === stem(w)))) sum += 3 * q.length
  // prefer names that start with the query and short, plain names
  const first = nameT[0] && stem(nameT[0]) === stem(q[0]) ? 1.5 : 0
  return sum / q.length + (hits / q.length) * 2 + first - nameT.length * 0.05
}

/** Every word of the query must appear in name, brand or synonyms. */
export function matchFood(f: Pick<Food, 'name' | 'brand' | 'synonyms'>, query: string): boolean {
  return foodScore(f, query) > 0
}

/** Ranked search over own foods (boosted by use) and built-in foods. */
export function searchFoods(query: string, mine: Food[], limit = 40): Food[] {
  const own = new Set(mine.map((f) => f.id))
  const pool = [...mine, ...BUILTIN_FOODS.filter((f) => !own.has(f.id))]
  return pool
    .map((f) => ({ f, s: foodScore(f, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s + Math.min(2, b.f.useCount * 0.3) - (a.s + Math.min(2, a.f.useCount * 0.3)))
    .slice(0, limit)
    .map((x) => x.f)
}
