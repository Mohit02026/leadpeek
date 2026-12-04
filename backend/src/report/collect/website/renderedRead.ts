// Whether the homepage was re-read in a browser because the plain read showed none of the Google profile phones.
// 'not-needed': the plain read already showed a profile phone (or no location has one), nothing was re-read.
// 'done': the browser read of the homepage came back and replaced the plain one.
// 'failed': a browser read was needed but did not come back (error, wall, cost cap, direct crawl with no browser).
export type RenderedRead = 'not-needed' | 'done' | 'failed'
