# Deploying Pixel Forge on GitHub Pages

Upload the **contents** of this folder to the root of the GitHub repository. Do not upload this folder itself as an extra nested directory, and do not upload only `index.html`.

The repository root must contain:

```
index.html
css/style.css
js/
assets/
.nojekyll
```

In the repository settings, enable **Pages** and select **Deploy from a branch**, then choose the branch that contains these files and the `/(root)` folder.

After GitHub finishes deploying, open the Pages address with a trailing slash, for example `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.
