begin;

insert into public.categories (slug, name_en, name_hi, sort_order) values
  ('rasan', 'Rasan', 'राशन', 1),
  ('daily-use', 'Daily Use', 'दैनिक उपयोग', 2),
  ('tobacco', 'Tobacco', 'तंबाकू', 3),
  ('snacks-toffee', 'Snacks & Toffee', 'नाश्ता और टॉफी', 4),
  ('cosmetics', 'Cosmetics', 'सौंदर्य सामग्री', 5),
  ('pooja-samagri', 'Pooja Samagri', 'पूजा सामग्री', 6),
  ('general-items', 'General Items', 'सामान्य वस्तुएँ', 7),
  ('rakesh-masala', 'Rakesh Masala', 'राकेश मसाला', 8);

commit;
