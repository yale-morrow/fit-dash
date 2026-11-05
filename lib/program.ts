type Exercise = [options: string, sets: number, reps: string, rir: string];
export const program: { title: string; note?: string; exercises: Exercise[] }[] = [
{ title:"Chest · Delts · Triceps", exercises:[
["Incline Smith press|Incline converging machine press",3,"6–10","1"],["Converging chest press",3,"8–12","1"],["Cable fly",2,"10–15","0–1"],["Single-arm cable lateral raise",4,"10–20","0–1"],["Overhead cable triceps extension",3,"8–12","0–1"],["Cable pressdown",2,"10–15","0–1"]] },
{ title:"Back · Biceps · Rear delts", exercises:[
["Neutral-grip pulldown|Medium-grip pulldown",3,"6–10","1"],["Chest-supported row",3,"6–10","1"],["Single-arm cable lat row|Single-arm cable pulldown",2,"10–15","0–1"],["Reverse pec deck",3,"12–20","0–1"],["Incline dumbbell curl",3,"8–12","0–1"],["Preacher curl",2,"10–15","0–1"]] },
{ title:"Legs · Plyometrics", note:"Do your explosive work first.", exercises:[
["Hack squat|Leg press",2,"6–10","1–2"],["Romanian deadlift",2,"6–10","1–2"],["Seated leg curl|Lying leg curl",2,"8–12","1"],["Calf raise",3,"8–15","0–1"]] },
{ title:"Rest", note:"Walking or easy cardio if you feel like it.", exercises:[] },
{ title:"Upper · Chest and back", exercises:[
["Incline Smith press|Incline converging machine press",3,"6–10","1"],["Neutral-grip pulldown|Medium-grip pulldown|Weighted pull-up",3,"8–12","1"],["Flat machine chest press|Converging chest press",3,"8–12","0–1"],["Chest-supported row",2,"8–12","1"],["Cable lateral raise",3,"12–20","0–1"],["Rear-delt cable fly|Reverse pec deck",2,"12–20","0–1"]] },
{ title:"Delts · Arms", exercises:[
["Seated machine shoulder press",3,"6–10","1"],["Cable lateral raise",4,"10–20","0–1"],["Reverse pec deck|Rear-delt cable fly",2,"12–20","0–1"],["Preacher curl",3,"8–12","0–1"],["Bayesian cable curl|Incline dumbbell curl",2,"10–15","0–1"],["Overhead cable triceps extension",3,"8–12","0–1"],["Cable pressdown",2,"10–15","0–1"]] },
{ title:"Rest or optional plyometrics", exercises:[] }
];
export const exerciseNames = new Set(program.flatMap(d => d.exercises.flatMap(e => e[0].split("|"))));
export function pacificDate(value: Date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(value);
}
