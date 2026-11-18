// Social profile links come from the client's old site and are often http://. These networks
// all serve https, so the page links and the JSON-LD sameAs always use the https form.
const NETWORK = /^http:\/\/((?:www\.|m\.)?(?:instagram|facebook|youtube|tiktok|twitter|x|linkedin|pinterest|yelp)\.com)\b/i

export const secureSocial = (url: string): string => url.replace(NETWORK, 'https://$1')
