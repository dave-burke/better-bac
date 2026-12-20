<template>
  <div>
    <p>
      To view your B.A.C. graph, tap <strong>Graph</strong> at the bottom of the main screen. This
      screen charts your estimated B.A.C. over time.
    </p>
    <p>
      By default, the graph shows the last <strong>12 Hours</strong>. Use the time-range buttons to
      switch to <strong>24 Hours</strong> or <strong>All</strong> to view your entire recorded
      history.
    </p>
    <p>
      A dashed horizontal reference line marks the B.A.C. limit set in
      <RouterLink to="/help/preferences">Preferences</RouterLink>. When your current estimated
      B.A.C. is above zero, the <strong>Project to zero</strong> toggle displays a dotted projection
      line showing when your B.A.C. is estimated to reach zero. You can also hover or tap points on
      the chart to inspect tooltips.
    </p>
    <p>
      Like the main screen, the graph updates automatically every 30 seconds while visible. Keep in
      mind that a real B.A.C. curve rises gradually as alcohol is absorbed, whereas this graph
      represents the simplified linear-decay model used by this app.
    </p>
  </div>
</template>
