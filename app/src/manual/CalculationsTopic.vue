<template>
  <div>
    <p>
      It depends on the calc method you choose in
      <RouterLink to="/help/preferences">Preferences</RouterLink>. No matter which calc method you
      choose, your estimated B.A.C. decreases by 0.015 per hour.
    </p>

    <h3>Widmark</h3>
    <p>
      This is the older and more widely recognized method. Basically, it divides the amount of pure
      alcohol in your drink across the fraction of your body mass that contains alcohol when you are
      intoxicated. Each drink increases your B.A.C. by <code>(vol × abv) / (weight × r)</code>,
      where <code>r</code> is the "Widmark constant"—the estimated fraction of body mass in which
      alcohol would be present if distributed at concentrations equal to blood. Based on empirical
      studies, it averages 0.68 for men and 0.55 for women.
    </p>

    <h3>Watson</h3>
    <p>
      This is a newer, potentially more precise method. Each drink increases your B.A.C. by
      <code>(vol × abv) × (0.80 / TBW)</code>, where 0.80 is the percentage of water in blood and
      <code>TBW</code> is your Total Body Water:
    </p>
    <ul>
      <li>
        For men: <code>TBW = 2.447 − (0.09516 × age) + (0.1074 × height) + (0.3362 × weight)</code>
      </li>
      <li>For women: <code>TBW = −2.097 + (0.1069 × height) + (0.2466 × weight)</code></li>
    </ul>
    <p>
      Basically, this is the same idea as the Widmark method, but with a more detailed estimation of
      the equivalent of the Widmark constant. You might notice that age and height only matter for
      the Watson method, and even then age only matters for men.
    </p>

    <h3>More info</h3>
    <p>
      The equations above omit unit conversions. For more information, look for the article
      "Prediction of Blood Alcohol Concentrations in Human Subjects" by Watson et al. As of December
      13th, 2010,
      <a
        href="http://dionysus.psych.wisc.edu/lit/Articles/WatsonP1981a.pdf"
        target="_blank"
        rel="noopener noreferrer"
        >the PDF</a
      >
      can be found on
      <a
        href="http://scholar.google.com/scholar?q=Watson+Prediction+of+Blood+Alcohol+Concentrations+in+Human+Subjects"
        target="_blank"
        rel="noopener noreferrer"
        >Google Scholar</a
      >.
    </p>

    <h3>The code</h3>
    <p>
      If you are so inclined, you can read
      <a
        href="https://github.com/dave-burke/better-bac/blob/master/app/src/domain/bac.ts"
        target="_blank"
        rel="noopener noreferrer"
        >the code</a
      >
      from this app that performs the calculations. Please let me know if you find any mistakes.
    </p>
  </div>
</template>
