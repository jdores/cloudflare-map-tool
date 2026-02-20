# Initial Idea

<!-- Describe your product idea here. -->

I want to create a tool where Cloudflare Sales employees can input the locations where theirs prospects are located, i.e., the prospects' sites.

The tool can receive these locations in a CSV file or as an input form. Acceptable inputs are city names, country names and [lat, lon] coordinates.

The tool also collects the locations of all the sites of Cloudflare Data centers daily at 01:00AM UTC. It captures this data from https://www.cloudflare.com/en-gb/network/, and fetching this information in markdown format using the capability of Markdown for Agents (https://blog.cloudflare.com/markdown-for-agents/)

The website upon opening will display the world map with the Cloudflare Data centers locations. For that it will use Leaflet.js.

Once the user uploads the prospects sites locations, the tool will update the map with the prospects sites locations.

The Cloudflare Data centers locations will be displayed in orange, and the prospects sites locations will be displayed in blue.

The user can click a download button to receive the maps with the locations as an image file.

Some considerations about the locations:
- if the input is a city name, the tool will use the city's coordinates to display the location.
- if the input is a country name, the tool will consider the country's center coordinates to display the location.
- if the input is a [lat, lon] coordinates, the tool will use the coordinates to display the location.