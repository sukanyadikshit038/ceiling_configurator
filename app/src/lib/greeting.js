// The product screen's greeting, by the time of day where the reader is.
//
// Asked for: "add time based greetings on the landing page ... instead of what
// are you designing it will have - Good Morning/Afternoon/Evening, where would
// you like to start from today?"
//
// Morning from 5 am to noon, afternoon from noon to 5 pm, evening from 5 pm.
// After midnight it is still evening until 5: "Good Morning" at 2 am reads as
// a mistake to somebody who has not been to bed.

/** "Good Morning", "Good Afternoon" or "Good Evening", for the local hour. */
export function greetingFor(date = new Date()) {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'Good Morning'
  if (h >= 12 && h < 17) return 'Good Afternoon'
  return 'Good Evening'
}
