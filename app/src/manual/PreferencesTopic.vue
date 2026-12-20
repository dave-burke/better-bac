<template>
  <div>
    <p>
      Preferences lets you enter information about yourself used to estimate your B.A.C., along with
      several advanced settings described below.
    </p>

    <h3>About you</h3>
    <p>
      Choose your <strong>Gender</strong>, then enter your height, weight, and age. Your height
      should be in total inches for Imperial units or total centimeters for Metric units. For
      example, if you are 5'6" and using Imperial units, enter 66.
    </p>
    <p>Your weight should be in pounds for Imperial units or kilograms for Metric units.</p>

    <h3>Advanced</h3>
    <p>
      <strong>Appearance</strong> lets you choose between <strong>System</strong> (matching your
      device's light or dark theme automatically), <strong>Light</strong>, and
      <strong>Dark</strong>.
    </p>
    <p>
      <strong>Units</strong> can be set to either <strong>Imperial</strong> (inches, pounds, ounces)
      or <strong>Metric</strong> (centimeters, kilograms, milliliters). This sets the units for your
      height and weight—converting your saved values automatically—as well as the default volume
      units for new drinks. You can still switch between ounces and milliliters on a per-drink
      basis.
    </p>
    <p>
      <strong>Limit</strong> specifies a B.A.C. you consider your personal limit. It is used to
      calculate "Time to limit" on the main screen and draw the limit line on the graph. In every
      U.S. state, the legal driving limit is 0.08, but remember that all calculations are estimates
      and do not guarantee that you are able to safely or legally operate a motor vehicle (or do
      anything else for that matter).
    </p>
    <p>
      <strong>Calc method</strong> chooses which mathematical formula estimates your B.A.C. The
      <strong>Widmark</strong> method is based on the work of physician Erik Widmark and is the most
      well-known and widely used formula. The <strong>Watson</strong> method is based on Patricia E.
      Watson et al., "Prediction of Blood Alcohol Concentrations in Human Subjects; Updating the
      Widmark Equation" (1981). Watson et al. found that their equation was slightly closer to
      measured B.A.C. levels, though it is not as widely known as Widmark. More details are in the
      <RouterLink to="/help/calculations">How is my BAC calculated?</RouterLink> section of the User
      Manual.
    </p>
    <p>
      <strong>Max history days</strong> sets how many days a drink is kept in your history before
      being erased, and <strong>Max history items</strong> sets the maximum number of drinks kept in
      history. History cleanup runs when the app starts. There are edge cases where a cleared drink
      could affect your current B.A.C., though those involve a level of binge drinking that would
      render this app generally unuseful anyway.
    </p>
    <p>
      <strong>Alarms</strong> enables best-effort browser notifications when your estimated B.A.C.
      reaches your specified limit or zero. Alarms are off by default; turning them on prompts your
      browser for notification permission, and delivery depends on your browser and device settings.
    </p>
  </div>
</template>
