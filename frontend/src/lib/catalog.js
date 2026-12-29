import {
  Backpack, BookOpen, Calculator, FileText, Headphones, IdCard, KeyRound, Laptop, Milk, PencilRuler, Shapes, Shirt, Smartphone,
  Wallet, Watch,
} from "lucide-react";

// Same keys as CATEGORIES in backend/app/models.py.
export const CATEGORIES = {
  id_card: ["ID card", IdCard], phone: ["Phone", Smartphone], laptop: ["Laptop", Laptop], electronics: ["Electronics", Headphones],
  calculator: ["Calculator", Calculator], bag: ["Bag", Backpack], wallet: ["Wallet", Wallet], keys: ["Keys", KeyRound],
  books: ["Books and notes", BookOpen], stationery: ["Stationery", PencilRuler], documents: ["Documents", FileText],
  bottle: ["Bottle", Milk], accessories: ["Watch or specs", Watch], clothing: ["Clothes or shoes", Shirt], other: ["Other", Shapes],
};

// Named places at Rajalakshmi Engineering College, Thandalam. Edit this list freely: it fills the Where filter
// and the suggestions on the post form. People can type any other place when they post.
export const PLACES = [
  "Library", "C Block", "Workshop Block", "EB Block", "Canteen Block", "Auditorium", "Seminar Hall", "Exam Hall", "Computer Centre",
  "HUT Cafe", "REC Cafe", "White Stairs", "Xerox Shop", "Health Centre", "Indoor Stadium", "Football Ground", "Basketball Court",
  "Boys Hostel", "G Block Hostel", "Ladies Hostel", "Hostel Mess", "Parking", "College Bus", "Main Gate",
];

export const COLOURS = [
  "black", "white", "grey", "silver", "brown", "red", "blue", "green", "yellow", "pink", "purple", "orange", "gold", "multi",
];
