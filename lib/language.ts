import translations from "./hi.json";
const map: Record<string, string> = translations;
const lookup = (key: string) => (Object.hasOwn(map, key) ? map[key] : key);

export function hindi(text: string): string {
  const s = text.trim();
  const invalid = s.match(/^Check the (.+) field and try again\.$/);
  if (invalid)
    return "कृपया यह जानकारी जाँचें और दोबारा कोशिश करें — " + lookup(invalid[1]);
  const status = s.match(
    /^(Prize claim|Rehearsal)(?: · (.+?)\.| reminder\.)(?: Respond by (.+)\.)?$/,
  );
  if (status)
    return (
      lookup(status[1]) +
      " · " +
      (status[2] ? lookup(status[2]) : "अनुस्मारक") +
      (status[3]
        ? "। जवाब की समय सीमा " +
          new Date(status[3]).toLocaleString("hi-IN", { timeZone: "UTC" }) +
          " UTC"
        : "")
    );
  const issue = s.match(/^Account email (\w+)\. Review delivery/);
  if (issue)
    return (
      "ईमेल " +
      lookup(issue[1]) +
      "। डिलीवरी की जाँच करें और तय सहायता प्रक्रिया अपनाएँ।"
    );
  if (s.startsWith("Claim · ")) return "दावा · " + lookup(s.slice(8));
  return text.replace(
    /^(\s*)(.*?)(\s*)$/,
    (_, prefix, key, suffix) => prefix + lookup(key) + suffix,
  );
}
