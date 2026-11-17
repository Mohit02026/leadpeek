import { StaticContent } from '../types'

// Exchange Four's own supplied content for pages 11 to 13 (case studies, quote, how we work,
// contact). Copied from the Spec's expected.json; the same for every client. Typed and parsed
// against the contract so a stray edit fails at import, not in a rendered page.

export const EXCHANGE_FOUR: StaticContent = StaticContent.parse({
    "brand": {
      "name": "Exchange Four",
      "domain": "exchangefour.com",
      "logoPath": null,
      "footerLine": "Your SEO and AI search plan · Prepared by Exchange Four · exchangefour.com"
    },
    "howYouKnow": {
      "headline": "A chart, not a report.",
      "intro": "A daily ranking chart for every search that books appointments, from each door and across each city. Watch it like a stock chart. Traffic tells you nothing. Rankings that fill the schedule tell you everything.",
      "disclaimer": "Targets are what we’re working toward, not promises. Pages and authority take months to build."
    },
    "howWeWork": [
      {
        "title": "Month-to-month",
        "text": "No long-term contract. If we don’t move your rankings, you leave. We keep clients by getting them to the top."
      },
      {
        "title": "No fairy tales",
        "text": "Anyone who guarantees you #1 on Google is lying. Nobody controls Google. We guarantee the work and full visibility into it."
      }
    ],
    "proof": {
      "headline": "We’ve beaten Sephora and Estée Lauder.",
      "intro": "Anyone can write a case study. These are clients, with names.",
      "source": "Exchange Four client results.",
      "caseStudies": [
        {
          "id": "joanna-vargas",
          "client": "Joanna Vargas",
          "category": "Skincare",
          "stat": "433%",
          "text": "Return on ad spend, 133% more organic leads, and outranked Sephora and Estée Lauder."
        },
        {
          "id": "knockout-collision",
          "client": "Knockout Collision",
          "category": "Local",
          "stat": "100+",
          "text": "Keywords at #1 on Google, ahead of every local competitor. #1 on the map for its name."
        },
        {
          "id": "alborzismiles",
          "client": "AlborziSmiles",
          "category": "Healthcare",
          "stat": "43",
          "text": "Keywords on Google page one. 114% more users, 282% more page views."
        },
        {
          "id": "aop-consultancy",
          "client": "AOP Consultancy",
          "category": "SEO",
          "stat": "46.5K",
          "text": "Monthly organic sessions. 2,110 phone inquiries in three months."
        },
        {
          "id": "codiste",
          "client": "Codiste",
          "category": "AI and software",
          "stat": "ChatGPT",
          "text": "Now names Codiste among the best shops to work for. Some of their best hires found them there."
        },
        {
          "id": "ability-school-nj",
          "client": "Ability School NJ",
          "category": "Education",
          "stat": "921%",
          "text": "Increase in new users from SEO, with 997% session growth."
        }
      ],
      "quote": {
        "text": "Our website traffic grew by over 900% in less than a year. Exchange Four didn’t just deliver results, they changed how we think about digital.",
        "attribution": "Ability School NJ"
      }
    },
    "contact": [
      {
        "title": "Reply",
        "text": "Just hit reply. A real person reads it."
      },
      {
        "title": "Book",
        "text": "Ask for a call time and we’ll send it over."
      },
      {
        "title": "Visit",
        "text": "exchangefour.com"
      }
    ]
  })
