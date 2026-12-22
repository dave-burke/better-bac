<template>
  <div>
    <p>The main screen shows four things:</p>
    <ul>
      <li>Your current estimated B.A.C.</li>
      <li>
        The estimated time (in hours and minutes, such as 1h30m) until your B.A.C. reaches the limit
        set in <RouterLink to="/help/preferences">Preferences</RouterLink>
      </li>
      <li>The estimated time (in hours and minutes) until your B.A.C. reaches zero</li>
      <li>A list of the drinks you have entered recently</li>
    </ul>

    <p>Each drink in the list shows:</p>
    <ul>
      <li>The drink name and the time it was entered</li>
      <li>Volume, A.B.V., and the B.A.C. added by that drink</li>
      <li>Your B.A.C. before and after having that drink</li>
      <li>Time until that drink is out of your system (while it is still active)</li>
    </ul>

    <p>
      While the screen is visible, the app automatically updates your status every 30 seconds. You
      can switch away from or close the app, and it will catch up the next time you open it. It does
      not continuously update in the background in order to save battery life.
    </p>

    <p>
      Drinks that still count toward your B.A.C. are listed under
      <strong>In your system</strong>. The rest are listed under
      <strong>Out of your system</strong>.
    </p>

    <p>
      As time passes and your B.A.C. decreases, the app subtracts from the oldest drink in your
      system first. Once that drink reaches zero, it moves to
      <strong>Out of your system</strong>. This is a simplification to keep track of your drinks:
      your body does not actually process them one at a time or in order.
    </p>

    <p>
      Open any drink's ⋮ menu to choose <strong>Add again</strong> (which opens the drink form
      pre-filled with that drink's details), <strong>Edit</strong>, or <strong>Delete</strong>. Use
      <strong>Edit</strong> to correct a drink's name, A.B.V., volume, date, or time; tap
      <strong>Save</strong> and your B.A.C. is recalculated as if you had entered it that way. Your
      saved drinks list is not changed. Deleting a drink recalculates your B.A.C. as if you had
      never entered it, and briefly offers an <strong>Undo</strong> button in case you deleted it by
      mistake. You can also erase your entire history with <strong>Clear all drinks</strong> in the
      top-right app menu.
    </p>
  </div>
</template>
