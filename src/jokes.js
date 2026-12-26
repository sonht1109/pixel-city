// Each joke is a question and its answer. One student asks, then tells the answer.
export const jokes = [
  ['Why was the math book sad?', 'It had too many problems.'],
  ['Why did the student eat his homework?', 'The teacher said it was a piece of cake.'],
  ['What do you call a teacher who never farts in class?', 'A private tutor.'],
  ['Why did the music teacher need a ladder?', 'To reach the high notes.'],
  ['What is a snake’s favorite subject?', 'Hisss-tory.'],
  ['Why is 6 afraid of 7?', 'Because 7 8 9.'],
  ['Why did the kid bring a ladder to school?', 'He wanted to go to high school.'],
  ['What did zero say to eight?', 'Nice belt!'],
  ['Why was the geometry teacher late?', 'She took the rhombus.'],
  ['What flies around the school at night?', 'The alpha-bat.'],
  ['Why did the clock get sent out of class?', 'It tocked too much.'],
  ['What is the king of all school supplies?', 'The ruler.'],
  ['Why do magicians get good grades?', 'They know all the trick questions.'],
  ['Why did the teacher wear sunglasses?', 'Her students were too bright.'],
  ['What did the pencil say to the paper?', 'I dot my i’s on you.'],
  ['Why was the broom late for school?', 'It over-swept.'],
  ['What did you learn at school today?', 'Not enough. I must go back tomorrow.'],
  ['Why did the computer go to the nurse?', 'It had a virus.'],
  ['What is a computer’s favorite snack?', 'Micro-chips.'],
  ['Why did the student sit on her watch?', 'She wanted to be on time.'],
  ['Why can’t your nose be 12 inches long?', 'Then it would be a foot.'],
  ['What do you call a bear with no teeth?', 'A gummy bear.'],
  ['Why don’t eggs tell jokes?', 'They would crack up.'],
  ['What do you call cheese that is not yours?', 'Nacho cheese.'],
  ['Why did the banana go to the doctor?', 'It was not peeling well.'],
  ['What do you call a sleeping dinosaur?', 'A dino-snore.'],
  ['Why did the cookie cry?', 'Its mom was a wafer too long.'],
  ['What did the big flower say to the little one?', 'Hi, bud!'],
  ['Why are ghosts bad liars?', 'You can see right through them.'],
  ['How does the ocean say hello?', 'It waves.'],
  ['Why did the bicycle fall over?', 'It was two-tired.'],
  ['What do you call a fish without an eye?', 'A fsh.'],
  ['Why did the chicken join a band?', 'It had the drumsticks.'],
  ['What do cows do on the weekend?', 'They go to the moo-vies.'],
  ['Why do bees have sticky hair?', 'They use honeycombs.'],
  ['What did one wall say to the other?', 'Meet you at the corner.'],
  ['Why can’t you trust stairs?', 'They are always up to something.'],
  ['What is orange and sounds like a parrot?', 'A carrot.'],
  ['Why did the tomato turn red?', 'It saw the salad dressing.'],
  ['What kind of tree fits in your hand?', 'A palm tree.'],
  ['Why is a football stadium so cool?', 'It is full of fans.'],
  ['What do you call a dog that does magic?', 'A labracadabrador.'],
  ['Why did the scarecrow win a prize?', 'He was outstanding in his field.'],
  ['How do you make an octopus laugh?', 'With ten-tickles.'],
  ['What did the traffic light say to the bus?', 'Don’t look, I’m changing!'],
  ['What has four wheels and flies?', 'A garbage truck.'],
  ['Why don’t motorbikes sleep standing up?', 'They do. They have a kickstand.'],
  ['What did the noodle say to the chopsticks?', 'Stop picking on me!'],
  ['Why did the noodle go to school?', 'It wanted to be a little pho-nomenal.'],
  ['What do you call fake pasta?', 'An impasta.'],
  ['What is the opposite of a croissant?', 'A happy uncle.'],
  ['Why did the phone wear glasses?', 'It lost its contacts.'],
  ['How do trees get online?', 'They log in.'],
  ['Why was the belt sent to the principal?', 'It held up a pair of pants.'],
  ['What did the left eye say to the right eye?', 'Something between us smells.'],
  ['Why do fish live in salt water?', 'Pepper makes them sneeze.'],
  ['What did the volcano say to its friend?', 'I lava you.'],
  ['Why did the turtle cross the lake?', 'To return the king’s sword!'],
  ['Why are pixels never lonely?', 'They always stick together.'],
  ['Why did the pixel fail art class?', 'It could not draw the line.'],
  ['What is a pixel’s favorite dance?', 'The square dance.'],
  ['My grades are like the sea.', 'All below C level.'],
  ['I told my dad I got 100 today.', '40 in math and 60 in English.'],
  ['Teacher asked me to name two pronouns.', 'I said: “Who, me?”'],
]

const laughs = ['Hahaha!', 'Hihihi!', 'LOL!', 'Good one!', 'Oh no…', 'Stop, my tummy!', 'Again?!']

// Seconds of one round: the question, the answer, the laugh and a break.
const [answer, laugh, quiet, round] = [4.5, 8, 10, 17]

/** Members at the same spot, for example at a door, look like one person. */
export function hasCompany(speaker, members, position) {
  const a = position(speaker)
  return members.some((other) => {
    if (other === speaker) return false
    const b = position(other)
    return Math.hypot(a.x - b.x, a.z - b.z) >= 0.5
  })
}

/** What a group says now: one line from one member, or nothing. */
export function chatter({ members, talk }, time) {
  if (members.length < 2) return null
  const turn = Math.floor((time + talk) / round)
  const at = (time + talk) % round
  if (at >= quiet) return null
  const pick = Math.floor(talk * 97) + turn
  const teller = turn % members.length
  // A large step visits all jokes before a repeat, because the list has no common factor with it.
  const [ask, tell] = jokes[(pick * 37) % jokes.length]
  if (at < laugh)
    return { speaker: members[teller], text: at < answer ? ask : tell, opening: at < answer }
  return { speaker: members[(teller + 1) % members.length], text: laughs[pick % laughs.length] }
}
