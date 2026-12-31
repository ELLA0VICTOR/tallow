export const browserLimit=3
export const networkLimit=12
export const closed={
 browser:"You've used your 3 free jobs for today.",
 network:"Your network has used its free jobs for today.",
 day:"Today's free jobs are all used."
}
export type Closure=keyof typeof closed
