import {
  Backpack, BookOpen, FileText, Gem, KeyRound, Laptop, PawPrint, Shapes, Shirt, Volleyball, Wallet,
} from "lucide-react";

// Same keys as CATEGORIES in backend/app/models.py.
export const CATEGORIES = {
  bag: ["Bag", Backpack], wallet: ["Wallet", Wallet], electronics: ["Electronics", Laptop], keys: ["Keys", KeyRound],
  documents: ["Documents", FileText], pet: ["Pet", PawPrint], clothing: ["Clothing", Shirt], jewellery: ["Jewellery", Gem],
  books: ["Books", BookOpen], sports: ["Sports", Volleyball], other: ["Other", Shapes],
};

// Named places on your campus. Edit this list freely: it fills the Where filter and the suggestions on the post form.
export const PLACES = [
  "Central Library", "Canteen", "Sports Ground", "Gym", "Admin Block", "Main Gate", "Bus Stop",
  "Hostel Block A", "Hostel Block B", "Hostel Block C", "Lecture Hall 1", "Lecture Hall 2",
  "Computer Lab", "Auditorium", "Parking", "Cafeteria",
];

export const COLOURS = [
  "black", "white", "grey", "silver", "brown", "red", "blue", "green", "yellow", "pink", "purple", "orange", "gold", "multi",
];
