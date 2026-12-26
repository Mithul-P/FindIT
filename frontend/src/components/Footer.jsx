import { Logo } from "./Navbar";

export default function Footer() {
  return (
    <footer>
      <Logo />
      <p>
        The campus lost and found that compares photos for you. Example photos from the{" "}
        <a href="https://github.com/google/dreambooth">DreamBooth dataset</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), cropped, by @laurachouette, @milada_vigerova,
        Yuanzhen Li and Nataniel Ruiz.
      </p>
    </footer>
  );
}
