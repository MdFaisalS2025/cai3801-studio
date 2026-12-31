// Week 5 moves. State figures trace to core/case-core.js (Pennsylvania, New York, California, Texas).
module.exports = {
  week: 5,
  design: {
    task: "Dana has one spot on her phone's lock screen and ten seconds in the elevator. Someone suggests Pennsylvania's sales. They look wonderful: $20,246 in 2014 and $42,688 in 2017, more than double. In those same four years, Pennsylvania lost $15,293. Design the one number that belongs on that screen. A good one would have warned her.",
    fields: {
      user: "Who else might read this number, and when?",
      decision: "What will Dana do differently when it moves?",
      fail: "How could the number look good while things get worse?",
      approver: "Who owns the number and fixes it when it's wrong?"
    },
    checks: [
      "My number would have warned Dana about Pennsylvania.",
      "It comes with a comparison, such as last month or a target.",
      "I named one way my own number could fool her."
    ],
    example: {
      user: "The manager of a campus coffee cart, checking a phone between classes.",
      decision: "Whether to call in a second person for the afternoon. The number is drinks per staff hour, next to the same day last week.",
      fail: "It looks great when the cart is short of staff and the line is out the door. So I'd show the longest wait beside it.",
      approver: "The cart manager owns it. The shift lead fixes the count if the register was offline."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "The New York manager sent Dana a one-word caption for the state's results: \"Flawless.\" It's close. New York made $74,039 on $310,876 of sales, and 16 of its 17 product lines earn money. The other one is Tables, which sold $13,779 and lost $4,536. Rewrite the caption for Dana in 3 or 4 sentences. Give the number, the comparison and what it means. Be fair to New York, and don't hide Tables.",
    checks: [
      "My first sentence has a number and a comparison.",
      "Dana can see how big the Tables problem is next to the whole state.",
      "Every figure I used is in the prompt, or I can show how I worked it out."
    ],
    example: "California sold $45,430 of Tables from 2014 to 2017 and lost $304 on them. Bookcases sold less, $27,559, but made $1,419. So Tables bring in the sales and Bookcases bring in the profit. Before we promote Tables again, I'd check how many of them were sold at a discount."
  },
  boss: null,
  stretch: {
    problem: "Dana's sales dashboard has 14 charts. Managers look at it for about ten seconds and close it. She wants the one thing that matters this week to be impossible to miss.",
    limit: "You can't remove any of the 14 charts. Every one of them belongs to someone.",
    sample: "Put the most important chart at the top left and make it larger. Use red for problems and green for good results, and add a short AI summary above the charts. Send managers an email alert when a key number changes sharply.",
    technique: {
      name: "Change the form",
      how: "Say the same thing with no bar chart and no line chart.",
      example: "A café stopped charting waste. It put the day's unsold muffins in a glass jar by the door."
    }
  },
  story: {
    act: 2,
    title: "The practice is over",
    text: "Someone has cleaned the whiteboard. In its place, Dana has taped up a calendar with real dates on it. \"Act one was about tools,\" she says. \"This is about money.\" The first page on her desk is a chart of Pennsylvania. The bars climb every year, and someone has drawn a small rocket beside them. Dana turns the page over and writes one number on the back: −$15,293. \"Both sides of this page are correct,\" she says. \"On Thursday I was about to praise one of them in front of two hundred people.\""
  },
  moment: {
    type: "vote",
    title: "Chart makeover",
    minutes: 25,
    steps: [
      "Show the weak chart: a pie of Texas sales with 17 slices, a rainbow of colors and the title \"Sales\". Ask what Dana would do after seeing it. (3 min)",
      "Pairs sketch a better one on paper. Dana will pick one product line to review on Thursday. (7 min)",
      "Show makeovers A and B. Both are clean and correct. Vote once for the one Dana should get. (3 min)",
      "Two volunteers defend A, and two defend B. Each names the decision their chart supports. (5 min)",
      "Close the vote, show the result, and open the notes. (3 min)",
      "Pairs rewrite the title of their own sketch so it says what the chart found. (4 min)"
    ],
    online: "Open for 5 days. Sketch your own version first and keep it. Vote for A or B, then rewrite your sketch's title in one line. The notes open when the vote closes.",
    backup: "Draw both makeovers on the board or print them. Vote by moving to the left or right side of the room.",
    data: {
      title: "Which makeover should Dana get?",
      prompt: "Dana needs to pick one Texas product line to review on Thursday. The weak chart was a pie of sales with 17 slices, titled \"Sales\". Here are two makeovers by staff. Both use the same data, 2014 to 2017.",
      options: [
        {
          id: "a",
          text: "Makeover A. Title: \"Phones lead Texas sales at $28,590\". A bar for each of the 17 product lines, longest first. Bar length is sales. Gray bars made money, and orange bars lost money.",
          reveal: "A clear improvement, and it shows two measures at once. But the longest bars get the attention, and Phones made $3,222. Binders lost the most, and they sit in the middle with a short bar: $9,043 of sales."
        },
        {
          id: "b",
          text: "Makeover B. Title: \"Nine of 17 Texas product lines lose money, and Binders lose the most\". A bar for each line, worst first. Bar length is profit. Binders are at the top at −$14,705.",
          reveal: "It leaves out sales, so Dana can't see how big each line is. For Thursday's decision, that is fine. The product to review is the first thing she sees, and the title already says why."
        }
      ],
      debrief: "Neither chart is wrong. A answers \"what do we sell?\" B answers \"what should I look at?\" Pick the decision first, then the measure, then the order of the bars. If Dana were planning shelf space, A might win.",
      label: "Makeovers written by staff. Texas figures come from the course dataset."
    }
  },
  matched: {
    q: "The control total for Texas sales is $170,188. Your export adds up to $230,781. The category totals are Technology $65,104, Furniture $60,593 and Office Supplies $44,491. Which rows are most likely in there twice?",
    o: ["The Grand Total row", "The Technology rows", "The Furniture rows", "The Office Supplies rows"],
    a: 2,
    w: "The export is $60,593 too high, which is exactly the Furniture total. An extra Grand Total row would add $170,188. The size of the gap often tells you where to look.",
    comp: "critical"
  },
  hints: {
    "w05-exactly-double": "Think about which rows in an export already contain the sum of other rows. What happens when you add them all? See Section 5.1.",
    "w05-ten-second-check": "You can't compare anything until you have the export, and you shouldn't draw anything until the numbers agree.",
    "w05-furniture-margin": "Margin is the part of each sales dollar that is left as profit. Which number goes on the bottom?",
    "w05-unsupported-line": "Check the sign of the profit figure behind each sentence. Section 5.2 is about captions that hold up.",
    "w05-caption-standard": "Look for three things in one caption: a number, a comparison and what to do about it. See Section 5.2.",
    "w05-dot-double": "Test each sentence on an export where a Grand Total row has slipped in. Is it still good advice?",
    "w05-missing-category": "The summary and the source disagree. Where would you look to find out which one is right?",
    "w05-z-pattern": "Trace the letter Z with your finger. Where does your eye land before it moves?",
    "w05-color-meaning": "For each option, ask what the color tells the reader. If you can't name one meaning, it breaks the rule.",
    "w05-line-for-dana": "She has one sentence and no calculator. Which one compares the two and says where to look?"
  }
};
