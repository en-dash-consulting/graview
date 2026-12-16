---
"@graview/primitives": patch
---

A long list scrolled to its end in Safari stays at its end. A step of a long list's rows near the screen takes out the rows of the blocks it lets go of and puts an empty item as tall in their place, and WebKit, laying that step out, held the scroll to a shorter page on the way: the page jumped back up by the blocks let go of, and the last row never came clear of what is fixed at the window's foot. The list is now held at its height while a step is drawn, and let go once it is laid out.
