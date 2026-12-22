<template>
  <div>
    <h3>Choosing a saved drink</h3>
    <p>
      When you have a drink, tap <strong>Add</strong> at the bottom of the main screen. This opens
      your saved drinks list, where you can search by name and tap a drink to open the drink form
      pre-filled with its details, or tap <strong>Custom drink</strong> to enter one from scratch.
    </p>

    <h3>Adding a custom drink</h3>
    <p>
      To enter a drink yourself, tap <strong>Add</strong> from the main screen and then tap
      <strong>Custom drink</strong>. This form lets you describe a drink so it can be added to your
      B.A.C. calculation.
    </p>
    <p>
      <strong>A.B.V.</strong> is the percentage of the drink that is pure alcohol. Enter a number
      only—do not include the % sign. For tips on figuring out a drink's A.B.V., see
      <RouterLink to="/help/abv-howto">How do I know the ABV of my drink?</RouterLink>.
    </p>
    <p>
      <strong>Volume</strong> defaults to ounces for Imperial units or milliliters for Metric units,
      and you can toggle between <strong>oz</strong> and <strong>ml</strong> right beside the field.
      A typical bottled beer is 12 oz (355 ml), a 750 ml bottle of wine is about 25 oz, a glass of
      wine is usually 3 to 6 oz (89–177 ml), and a standard U.S. shot is 1.5 oz (44 ml).
    </p>
    <p>
      <strong>Time</strong> defaults to the current time, or you can pick an earlier time if you
      forgot to log a drink right away. You can enter a time going back up to 24 hours. If you enter
      a time later than the current clock time (for example, it is 7:00 PM and you enter 8:00 PM),
      the app interprets it as 8:00 PM yesterday rather than later tonight.
    </p>
    <p>
      Tap <strong>Add Drink</strong> to log the drink, or tap <strong>Cancel</strong> or
      <strong>Back</strong> to leave without adding anything.
    </p>

    <h3>Have another</h3>
    <p>
      To log another round of a drink already in your history on the main screen, open that drink's
      ⋮ menu and tap <strong>Add again</strong>. This opens the drink form pre-filled with that
      drink's details and <em>creates a new drink entry—it does not edit the earlier drink</em>. To
      correct the earlier drink instead, choose <strong>Edit</strong> from the same menu.
    </p>

    <h3>Managing your saved drinks</h3>
    <p>
      Whenever you log a custom drink, it is saved to your drinks list for future use. From the
      saved drinks screen, tap <strong>Update list</strong> to download A.B.V. data from the
      official web feed, or open the top-right ⋮ menu to import from the official web feed, a custom
      URL, or a local JSON file, or to export your saved drinks as a JSON file.
    </p>
  </div>
</template>
