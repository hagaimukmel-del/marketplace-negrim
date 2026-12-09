/** Shown only to the operator while EXPO_SURVEY_OPEN is off: the public gets a 404. */
export default function PreviewStrip() {
  return (
    <div className="bg-stone-900 px-4 py-1.5 text-center text-sm font-bold text-white">
      תצוגה מקדימה למנהל. הדפים סגורים לציבור עד שמפעילים את EXPO_SURVEY_OPEN. ההצבעות שלך נשמרות כבדיקה ולא נספרות.
    </div>
  )
}
