const moods =
  'Amber Brisk Candid Drowsy Early Faint Gentle Hazel Idle Jolly Keen Late Mellow Nimble Odd Patient Quiet Rusty Slow Tidy Upbeat Velvet Wry Young'.split(
    ' ',
  )
const animals =
  'Badger Crane Dormouse Egret Finch Gecko Heron Ibex Jackdaw Kestrel Lynx Marten Newt Otter Pika Quail Robin Stoat Tern Urchin Vole Wren Yak Zebra'.split(
    ' ',
  )

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]

export const newAlias = () => `${pick(moods)} ${pick(animals)}`
