export const guides = [
  {
    slug: 'adhesive-consumption',
    title: 'How much adhesive will a production run use?',
    intro: 'Estimate bottles, cost per accepted bond and a reorder quantity from a measured trial.',
    sections: [
      ['Measure actual consumption', 'Record the starting and ending adhesive inventory for one grade. Count partial bottles as fractions of a full bottle. Include setup, purges and rejects. Count only parts that passed inspection in the output.'],
      ['Use the right denominator', 'Divide bottles consumed by accepted parts. Multiply that rate by the next run size. For cost per accepted bond, divide the trial adhesive spend by the number of bonds on accepted parts. Record labor, downtime and scrap costs separately.'],
      ['Work through an example', 'Four bottles for 2,000 good parts means 500 parts per bottle. With one bond per part and an illustrative $45.99 bottle cost, adhesive costs $0.09198 per accepted bond. A run of 18,000 parts consumes 36 bottles. With six usable bottles in stock, buy 30.'],
      ['Check the assumptions', 'Repeat the measurement if nozzle, operator, bottle size or joint geometry changes. A short trial with a large startup loss can overstate steady consumption. Compare repeat runs before committing to a case order.'],
    ],
    action: 'Calculate my run', href: '/calculators',
  },
  {
    slug: 'production-trial', title: 'How to qualify an adhesive in a production trial',
    intro: 'Build a repeatable comparison against the current process before changing products.',
    sections: [
      ['Define a pass before testing', 'Write down service loads, environmental exposures, acceptable failure modes, sample size and acceptance limits. Agree on a test method with the responsible engineer. Confirm handling controls against the current safety data sheet.'],
      ['Keep a control', 'Use the current approved process as a control. Label each coupon with material grade, finish, product lot and preparation. Keep geometry, dispensing method, clamping, humidity and cure schedule consistent. Vary one factor per comparison.'],
      ['Separate fixture time from release', 'A data sheet may define fixture time at only 0.1 N/mm² under controlled conditions. Check the linked Henkel sheets for that definition. Establish handling and full service performance separately on production parts.'],
      ['Document the decision', 'Record individual results, scatter and failure locations after the agreed conditioning. Include rejected parts in the record. Keep the existing process until the responsible reviewer approves the change.'],
    ],
    action: 'Get the trial worksheet', href: '/calculators',
  },
  {
    slug: 'epdm-aluminum-peel', title: 'Why an EPDM to aluminum joint peels at the edge',
    intro: 'Separate surface effects from geometry when a rubber seal lifts off a metal housing.',
    sections: [
      ['Preserve both faces', 'Photograph the start of the peel before touching or cleaning either face. Mark where adhesive remained on the aluminum, transferred to the EPDM or tore through the rubber. Location alone cannot establish the cause.'],
      ['Compare a good lot', 'Check EPDM compound, release agents, aluminum finish, handling, time after preparation and cure history against a retained passing part. Changes to surface treatments require supplier guidance.'],
      ['Reproduce the load', 'Check whether installation stretches the seal or leaves a lifted edge. Compare matched assemblies with and without that installation stress under representative conditions. A shear test alone cannot establish peel durability.'],
      ['Close the evidence gap', 'Request peel and aging data for your exact EPDM compound and metal finish. Neoprene and nitrile fixture times cannot establish EPDM compatibility. Record individual failures and validate the proposed change against a control.'],
    ],
    action: 'Investigate a bond failure', href: '/failure',
  },
];
