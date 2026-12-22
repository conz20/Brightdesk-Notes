// Ready-made pages for the New page: headings in colour, tables and boxes to tick. Every word can be changed.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesReadyPages = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Only what a page may hold: headings, text, lists, tables, lines, and colours on words.
  const safe = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tint = (text, colour) => `<span style="color: ${colour}">${safe(text)}</span>`;
  const mark = (text, colour = '#fff2a8') => `<span style="background-color: ${colour}; color: #2b2b33">${safe(text)}</span>`;
  const p = (text = '') => `<p>${text || '<br>'}</p>`;
  const tick = (text, done = false) => `<p>${done ? '☑' : '☐'}\u00a0${safe(text)}</p>`;
  const list = (...texts) => `<ul>${texts.map(text => `<li>${safe(text)}</li>`).join('')}</ul>`;
  const steps = (...texts) => `<ol>${texts.map(text => `<li>${safe(text)}</li>`).join('')}</ol>`;
  const bold = text => `<strong>${safe(text)}</strong>`;
  const table = (heads, ...rows) =>
    `<table>${heads.length ? `<thead><tr>${heads.map(head => `<th>${safe(head)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows
      .map(row => `<tr>${row.map(cell => `<td>${cell.startsWith('<') ? cell : safe(cell) || '<br>'}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  const page = colour => ({
    head: text => `<h2>${tint(text, colour)}</h2>`
  });

  const PURPLE = '#a05fd0';
  const BLUE = '#4a86e8';
  const GREEN = '#3f9a5c';
  const ORANGE = '#d0691f';
  const TEAL = '#1f968d';
  const RED = '#d9534f';

  const PAGES = [
    {
      id: 'ready-meeting',
      name: 'Meeting notes',
      group: 'Work',
      about: 'Write down who was there, what you talked about, what was decided and who does what.',
      inside: ['A table for the date, place and people', 'Agenda and decisions', 'Tasks with a name and a day'],
      words: 'minutes agenda',
      content() {
        const { head } = page(PURPLE);
        return [
          table([], [bold('Date'), 'Tuesday, 10 am to 11 am'], [bold('Place'), 'Room 2'], [bold('People'), 'Grace, Sam, Ivy and Leo']),
          head('What we talk about'),
          steps('What has happened since last time', 'The open day', 'New opening times'),
          head('Notes'),
          list('Last open day had 240 visitors.', 'Most people came before lunch.', 'The car park was too small.'),
          head('What we decided'),
          p(mark('The open day is on the second Saturday of March.')),
          head('Who does what'),
          table(
            ['Task', 'Who', 'By when'],
            ['Book the hall', 'Grace', 'Friday'],
            ['Ask about parking', 'Leo', 'Next Tuesday'],
            ['Write the invitation', 'Ivy', 'End of the month']
          )
        ].join('');
      }
    },
    {
      id: 'ready-project',
      name: 'Project overview',
      group: 'Work',
      about: 'One page that tells everyone what the project is, where it stands and what comes next.',
      inside: ['The goal in one sentence', 'A table of steps and dates', 'Risks and open questions'],
      words: 'plan status',
      content() {
        const { head } = page(BLUE);
        return [
          p(`${bold('Goal:')} a new website that answers the ten most common questions.`),
          table(
            ['Step', 'Who', 'Ready by', 'State'],
            ['Talk to customers', 'Ivy', '12 March', mark('Done', '#cdebd2')],
            ['Two designs', 'Sam', '2 April', mark('Going', '#fff2a8')],
            ['Build and test', 'Leo', '20 May', mark('Not started', '#e4e6ee')]
          ),
          head('This week'),
          tick('Choose one of the designs', true),
          tick('Write the text for the first page'),
          tick('Order the pictures'),
          head('What could go wrong'),
          list('The pictures arrive late.', 'The old website stops before the new one is ready.'),
          head('Open questions'),
          p('Who answers messages from the website?')
        ].join('');
      }
    },
    {
      id: 'ready-lecture',
      name: 'Lecture notes',
      group: 'School',
      about: 'Follow a lesson or a lecture, mark what is important and sum it up at the end.',
      inside: ['Subject, teacher and date', 'Key ideas and new words', 'Questions and a short summary'],
      words: 'class university lesson',
      content() {
        const { head } = page(TEAL);
        return [
          table([], [bold('Subject'), 'Biology'], [bold('Teacher'), 'Dr Ana Ruiz'], [bold('Topic'), 'How plants make food']),
          head('Key ideas'),
          list('Plants use light, water and carbon dioxide.', 'They make sugar and give off oxygen.', 'It happens in the green parts of the leaf.'),
          p(mark('Important: without light the plant stops making sugar.')),
          head('New words'),
          table(['Word', 'What it means'], ['Photosynthesis', 'Making sugar with the help of light'], ['Chlorophyll', 'What makes leaves green']),
          head('My questions'),
          tick('What do plants do at night?'),
          tick('Why do leaves turn red in autumn?'),
          head('In three sentences'),
          p('Plants make their own food from light, water and air. The green in the leaves catches the light. What is left over is the oxygen that we breathe.')
        ].join('');
      }
    },
    {
      id: 'ready-cornell',
      name: 'Cornell notes',
      group: 'School',
      about: 'A well-known way to study: questions on the left, notes on the right and a summary below.',
      inside: ['Two columns for questions and notes', 'A summary below', 'Good for learning by heart'],
      words: 'study method revision',
      content() {
        const { head } = page(BLUE);
        return [
          p(`${bold('Topic:')} The water cycle`),
          table(
            ['Questions', 'Notes'],
            ['Where does rain come from?', 'The sun warms the sea. Water rises into the air as vapour.'],
            ['Why do clouds form?', 'High up it is cold. The vapour turns into tiny drops.'],
            ['When does it rain?', 'The drops join until they are too heavy to stay up.'],
            ['Where does the water go?', 'Into rivers and the ground, and back to the sea.'],
            ['', '']
          ),
          head('Summary'),
          p('Water moves in a circle: up as vapour, down as rain and back to the sea. The sun keeps it going.')
        ].join('');
      }
    },
    {
      id: 'ready-week',
      name: 'Weekly planner',
      group: 'Planning',
      about: 'The whole week in one table, with the three things that matter most and room for notes.',
      inside: ['Monday to Sunday', 'Morning, afternoon and evening', 'Three goals for the week'],
      words: 'schedule timetable calendar',
      content() {
        const { head } = page(ORANGE);
        return [
          head('This week I want to'),
          tick('Finish the report'),
          tick('Go for a run twice'),
          tick('Call Grandma'),
          table(
            ['Day', 'Morning', 'Afternoon', 'Evening'],
            ['Monday', 'Team meeting', 'Write the report', 'Run'],
            ['Tuesday', 'Dentist at 9', '', 'Cook for friends'],
            ['Wednesday', '', 'Lunch with Sam', ''],
            ['Thursday', 'Write the report', '', 'Run'],
            ['Friday', 'Send the report', 'Tidy the desk', 'Cinema'],
            ['Weekend', 'Market', 'Garden', 'Rest']
          ),
          head('Not to forget'),
          list('Birthday card for Ella', 'Water the plants')
        ].join('');
      }
    },
    {
      id: 'ready-tasks',
      name: 'To-do list',
      group: 'Planning',
      about: 'What to do today, this week and later, with boxes to tick.',
      inside: ['Today, This week and Later', 'A click ticks a box'],
      words: 'tasks checklist',
      content() {
        const { head } = page(GREEN);
        return [
          head('Today'),
          tick('Answer the letter from the bank', true),
          tick('Buy bread and milk'),
          tick('Call the garage'),
          head('This week'),
          tick('Renew the library card'),
          tick('Plan the weekend'),
          tick('Clean the bicycle'),
          head('Later'),
          tick('Paint the fence'),
          tick('Look for a new lamp')
        ].join('');
      }
    },
    {
      id: 'ready-journal',
      name: 'Daily journal',
      group: 'Personal',
      about: 'A few quiet minutes a day: what you are grateful for, what happened and what you look forward to.',
      inside: ['Three good things', 'What happened today', 'One thing for tomorrow'],
      words: 'diary reflection',
      backgroundColor: '#fff8e8',
      content() {
        const { head } = page(RED);
        return [
          head('Three good things'),
          steps('Coffee in the sun.', 'A long talk with Sam.', 'The first tomato from the garden.'),
          head('Today'),
          p('Write whatever comes to mind. Short is fine.'),
          head('What I learned'),
          p('Some things are easier in the morning.'),
          head('Tomorrow'),
          tick('One thing I look forward to')
        ].join('');
      }
    },
    {
      id: 'ready-book',
      name: 'Reading notes',
      group: 'Personal',
      about: 'Remember what you read: the story in short, the best ideas and what you think of it.',
      inside: ['Title, writer and stars', 'The best ideas', 'What you think of it'],
      words: 'book review literature',
      backgroundColor: '#f7f0ff',
      content() {
        const { head } = page(PURPLE);
        return [
          table([], [bold('Title'), 'The Garden Year'], [bold('Writer'), 'R. Fielding'], [bold('Finished'), '14 February'], [bold('My stars'), '★★★★☆']),
          head('In short'),
          p('A woman takes over an old garden and learns, month by month, to leave some things alone.'),
          head('Ideas to keep'),
          list('Look first, then dig.', 'A garden is never finished.'),
          head('What I think'),
          p('Slow at the start, and then I did not want it to end. A good present for Ella.')
        ].join('');
      }
    },
    {
      id: 'ready-recipe',
      name: 'Recipe',
      group: 'Personal',
      about: 'Keep a recipe the way you like it: what you need on one side, what to do on the other.',
      inside: ['Time and number of people', 'Ingredients next to the steps', 'Your own tips'],
      words: 'cooking food kitchen',
      backgroundColor: '#eef8f0',
      content() {
        const { head } = page(GREEN);
        return [
          p(`${mark('35 minutes', '#cdebd2')} ${mark('4 people', '#cdebd2')} ${mark('Easy', '#cdebd2')}`),
          table(
            ['What you need', 'What to do'],
            ['1 kg tomatoes', 'Cut the tomatoes and the onion into pieces.'],
            ['1 onion', 'Fry the onion in the oil until it is soft.'],
            ['2 spoons of olive oil', 'Add the tomatoes and cook for five minutes.'],
            ['500 ml vegetable stock', 'Pour in the stock and cook for 25 minutes.'],
            ['Salt, pepper and basil', 'Blend, taste, and add the basil at the end.']
          ),
          head('Tips'),
          list('Better the next day.', 'A spoon of cream makes it mild for children.')
        ].join('');
      }
    },
    {
      id: 'ready-trip',
      name: 'Travel plan',
      group: 'Personal',
      about: 'Your trip on one page: where you sleep, what you see and what to take along.',
      inside: ['A table for every day', 'Addresses and booking numbers', 'A list for your suitcase'],
      words: 'holiday itinerary vacation',
      backgroundColor: '#edf6ff',
      content() {
        const { head } = page(BLUE);
        return [
          table(
            ['Day', 'Where', 'What we do', 'Where we sleep'],
            ['Friday', 'Hobart', 'Arrive at 4 pm, walk by the harbour', 'Harbour House'],
            ['Saturday', 'Hobart', 'Market in the morning, mountain after lunch', 'Harbour House'],
            ['Sunday', 'Port Arthur', 'Drive along the coast', 'Seaview Cabins'],
            ['Monday', 'Home', 'Plane at 6 pm', '']
          ),
          head('Booked'),
          tick('Plane', true),
          tick('Harbour House, two nights', true),
          tick('Car'),
          head('To take along'),
          tick('Rain jacket'),
          tick('Walking shoes'),
          tick('Camera and charger')
        ].join('');
      }
    },
    {
      id: 'ready-research',
      name: 'Research notes',
      group: 'School',
      about: 'Collect sources and findings around one question, and keep track of what you still need.',
      inside: ['Your question', 'A table of sources', 'Findings and what to do next'],
      words: 'sources thesis paper',
      content() {
        const { head } = page(ORANGE);
        return [
          p(`${bold('My question:')} do plants grow faster with music?`),
          head('Sources'),
          table(
            ['Source', 'What it says', 'Use it?'],
            ['Book: The Garden Year', 'Light matters more than anything else', 'Yes'],
            ['Interview with a gardener', 'Talks to her plants every day', 'Maybe'],
            ['My own test', '30 seeds in three groups', 'Yes']
          ),
          head('What I found'),
          list('Calm music: 16.8 cm on average.', 'Silence: 14.2 cm on average.'),
          p(mark('The difference is small, and ten plants in a group is not many.')),
          head('Next'),
          tick('Repeat the test with more plants'),
          tick('Write the first page')
        ].join('');
      }
    },
    {
      id: 'ready-class',
      name: 'Class schedule',
      group: 'School',
      about: 'Your lessons for the week in one table, with rooms and homework below.',
      inside: ['Monday to Friday', 'Rooms and times', 'Homework to tick off'],
      words: 'timetable school university',
      content() {
        const { head } = page(TEAL);
        return [
          table(
            ['Time', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
            ['9:00', 'Maths', 'English', 'Maths', 'Biology', 'English'],
            ['10:30', 'Biology', 'History', 'Art', 'Maths', 'Music'],
            ['12:00', 'Lunch', 'Lunch', 'Lunch', 'Lunch', 'Lunch'],
            ['13:00', 'Sport', 'Art', 'History', 'English', 'Free']
          ),
          head('Homework'),
          tick('Maths: page 42, numbers 1 to 8'),
          tick('English: read chapter 3'),
          tick('Biology: draw a leaf', true),
          head('Coming up'),
          list('History test on Wednesday', 'School concert at the end of the month')
        ].join('');
      }
    },
    {
      id: 'ready-talk',
      name: 'One-on-one talk',
      group: 'Work',
      about: 'Prepare a regular talk between two people: how it is going, what helps and what was agreed.',
      inside: ['Questions for both people', 'Goals and how far they are', 'What was agreed, with dates'],
      words: 'manager employee feedback check-in',
      content() {
        const { head } = page(TEAL);
        return [
          table([], [bold('Who'), 'Grace and Leo'], [bold('When'), 'Every second Thursday, 9 am'], [bold('Last time'), 'Talked about the new shift plan']),
          head('How is it going?'),
          list('Best thing since last time: the new shelves work well.', 'Hardest thing: mornings with only two people.'),
          head('Goals'),
          table(['Goal', 'How far', 'What helps'], ['Train two new people', mark('Going', '#fff2a8'), 'One quiet hour a day'], ['Fewer returns', mark('Done', '#cdebd2'), 'The checklist at the door']),
          head('To talk about'),
          tick('Holidays in July', true),
          tick('Course in October'),
          head('We agreed'),
          tick('Grace asks for a third person on Mondays, by Friday'),
          tick('Leo writes down the steps for opening, by next time')
        ].join('');
      }
    },
    {
      id: 'ready-interview',
      name: 'Interview notes',
      group: 'Work',
      about: 'Talk to people who apply for a job in the same fair way, and compare them calmly afterwards.',
      inside: ['The same questions for everyone', 'Points from 1 to 5', 'Your impression and the next step'],
      words: 'hiring applicant job recruitment',
      content() {
        const { head } = page(BLUE);
        return [
          table([], [bold('Name'), 'Ben Okafor'], [bold('Job'), 'Shop manager'], [bold('Interview'), 'Monday, 2 pm, with Grace and Ivy']),
          head('Questions'),
          table(
            ['Question', 'Answer in short', 'Points'],
            ['Tell us about a day that went wrong.', 'Power cut on a Saturday. Stayed calm and sold by candlelight.', '5'],
            ['How do you train someone new?', 'Shows it, does it together, then watches.', '4'],
            ['What would you change here?', 'A clearer sign outside.', '4']
          ),
          head('What stood out'),
          list('Asked good questions about the team.', 'Knows our kind of customers.'),
          p(mark('Can start in four weeks.')),
          head('Next'),
          tick('Call two people he has worked with'),
          tick('Write to him by Wednesday')
        ].join('');
      }
    },
    {
      id: 'ready-lab',
      name: 'Lab report',
      group: 'School',
      about: 'Write down an experiment so that someone else could do it again: question, steps, results and what they mean.',
      inside: ['Question and what you expect', 'Steps and a table of results', 'What you learned'],
      words: 'science experiment chemistry physics biology',
      content() {
        const { head } = page(GREEN);
        return [
          p(`${bold('Question:')} does salt change how fast ice melts?`),
          p(`${bold('What I expect:')} ice with salt melts faster.`),
          head('What I need'),
          list('Three bowls', 'Nine ice cubes of the same size', 'Salt, sugar and a clock'),
          head('Steps'),
          steps('Put three ice cubes in each bowl.', 'Add a spoon of salt to the first and a spoon of sugar to the second.', 'Write down when each bowl has only water.'),
          head('Results'),
          table(['Bowl', 'Test 1', 'Test 2', 'Average'], ['Salt', '31 minutes', '33 minutes', '32 minutes'], ['Sugar', '47 minutes', '45 minutes', '46 minutes'], ['Nothing', '58 minutes', '60 minutes', '59 minutes']),
          head('What it means'),
          p(mark('Salt made the ice melt almost twice as fast.')),
          p('Sugar helped a little. Next time I would use a thermometer and more ice.')
        ].join('');
      }
    },
    {
      id: 'ready-gifts',
      name: 'Gift ideas',
      group: 'Personal',
      about: 'Catch a good idea when somebody mentions it, and know what to buy when the birthday comes.',
      inside: ['People, ideas and birthdays', 'What is bought and wrapped', 'Sizes and favourite things'],
      words: 'birthday christmas presents shopping family',
      backgroundColor: '#fff8e8',
      content() {
        const { head } = page(RED);
        return [
          table(
            ['For', 'Birthday', 'Idea', 'State'],
            ['Ella', '8 September', 'A crime novel she has not read', mark('Bought', '#cdebd2')],
            ['Grandma', '2 October', 'A lamp for reading', mark('Looking', '#fff2a8')],
            ['Sam', '17 November', 'A cooking class for two', mark('Idea', '#e4e6ee')]
          ),
          head('Things people said'),
          list('Ella: my old scarf is falling apart.', 'Sam: I would love to make my own pasta.'),
          head('Good to know'),
          list('Grandma likes blue and does not like perfume.', 'Sam wears shoes in size 43.'),
          head('To do'),
          tick('Order the lamp', true),
          tick('Buy paper and ribbon')
        ].join('');
      }
    },
    // Its words come from the field notes in DeckCraft (MIT, see THIRD_PARTY_NOTICES.md).
    {
      id: 'ready-field-notes',
      name: 'Field notes',
      group: 'Personal',
      about: 'What you went out to see, and what you actually found.',
      inside: ['The plan for the day', 'Expected and found, side by side', 'What to pack next time'],
      words: 'walk hike nature trip outing artcraft deckcraft',
      content() {
        const { head } = page(TEAL);
        return [
          p(`${bold('Saturday on the ridge.')} What we went to see, and what we found.`),
          head('Plan'),
          list('Leave at dawn: cold, clear, little wind', 'Walk the west path', 'Be back before dusk'),
          head('What we saw'),
          table(['Expected', 'Found'], ['A clear view from the ridge', 'Low cloud on the ridge'], ['The creek on the map', 'The creek, and a better pencil']),
          head('Pack list for next time'),
          tick('Warmer gloves'),
          tick('A second pencil'),
          tick('The map that shows the creek', true)
        ].join('');
      }
    }
  ];

  // The papers were there already. Here they get a picture too.
  const PAPERS = [
    ['dotted-paper', 'Dotted paper', 'Small dots that help with lists, tables and little drawings.'],
    ['dot-grid-paper', 'Dot grid paper', 'A wider grid of dots for sketches and plans.'],
    ['triangle-paper', 'Triangle dot paper', 'Dots in triangles for drawing things in three dimensions.'],
    ['warm-paper', 'Warm paper', 'A soft yellow page that is easy on the eyes.'],
    ['blue-paper', 'Blue paper', 'A light blue page for a notebook with several colours.'],
    ['green-paper', 'Green paper', 'A light green page for a notebook with several colours.'],
    ['lavender-paper', 'Lavender paper', 'A light purple page for a notebook with several colours.']
  ].map(([id, name, about]) => ({
    id,
    name,
    group: 'Papers',
    about,
    inside: ['An empty page', 'Write, draw or add pictures on it'],
    words: 'background stationery colour'
  }));

  const items = Object.freeze(
    [...PAGES, ...PAPERS].map(({ id, name, group, about, inside, words }) => ({
      id,
      name,
      group,
      about,
      inside,
      words,
      pictures: 1
    }))
  );
  const source = id => {
    const found = PAGES.find(item => item.id === id);
    return found ? get(id) : { id };
  };
  // A page in the form that the page templates have.
  function get(id) {
    const found = PAGES.find(item => item.id === id);
    if (!found) return null;
    return {
      id,
      title: found.name,
      format: 'html',
      content: found.content(),
      tags: [],
      ...(found.backgroundColor ? { backgroundColor: found.backgroundColor } : {})
    };
  }

  return Object.freeze({ items, source, get });
});
