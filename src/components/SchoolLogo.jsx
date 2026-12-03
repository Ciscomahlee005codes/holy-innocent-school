import schoolLogo from "../assets/holy-logo.jpeg";

export default function SchoolLogo({ alt = "", className }) {
  return <img alt={alt} className={className} src={schoolLogo} />;
}
